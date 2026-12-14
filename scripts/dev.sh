#!/usr/bin/env bash
#
# DataSentry web local start and stop (after firma.bz's scripts/dev.sh).
# `start` runs each stage in order, waits for it to succeed, and stops
# immediately (without continuing to the next stage) if a stage fails. The last
# stage runs the app in the foreground: Ctrl+C stops it.
#
# Runs from anywhere (the repo root, scripts/, or elsewhere): every stage works
# from the repo's own folder, never the caller's.
#
# Usage:
#   ./scripts/dev.sh start [options]   bring the app up: dependencies, port, (build), server
#   ./scripts/dev.sh stop [options]    shut down the app on its port and this folder's dev server
#   (no command means start)
#
# Options:
#   --prod, --production      clean production build, then next start
#   --port=4000               run on another local port (default 4000)
#
# Flags combine and may come before or after the command, e.g.
#   ./scripts/dev.sh --port=4100 start
#   ./scripts/dev.sh stop --port=4100
#   ./scripts/dev.sh start --production --port=4001

set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# --- Flags ----------------------------------------------------------------------
COMMAND=""
MODE="dev"
PORT=4000

usage() {
  sed -n '/^# Usage:/,/^# *\.\/scripts\/dev\.sh start --production/p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

for arg in "$@"; do
  case "$arg" in
    start|stop)
      [ -n "$COMMAND" ] && { echo -e "${RED}Give one of start or stop, not both${NC}"; exit 2; }
      COMMAND="$arg" ;;
    --prod|--production) MODE="prod" ;;
    --port=*) PORT="${arg#--port=}" ;;
    -h|--help) usage; exit 0 ;;
    *) echo -e "${RED}Unknown option: $arg${NC}"; usage; exit 2 ;;
  esac
done
COMMAND="${COMMAND:-start}"

if ! [[ "$PORT" =~ ^[0-9]+$ ]] || [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
  echo -e "${RED}--port must be a number between 1 and 65535 (got: $PORT)${NC}"; exit 2
fi

step_num=0

log_stage() {
  step_num=$((step_num + 1))
  echo -e "\n${YELLOW}==> [Stage ${step_num}] $1${NC}"
}

log_ok() {
  echo -e "${GREEN}✔ $1${NC}"
}

fail_and_stop() {
  echo -e "${RED}✘ Stage ${step_num} failed: $1${NC}"
  echo -e "${RED}Stopping startup sequence. Fix the issue above before re-running.${NC}"
  exit 1
}

# Stop whatever listens on PORT. Only that port: dev servers on other ports
# (other worktrees, other sessions, firma.bz) are left running.
free_port() {
  local pids still
  pids="$(lsof -ti "tcp:${PORT}" -sTCP:LISTEN || true)"
  if [ -z "$pids" ]; then
    log_ok "port ${PORT} already free"
    return 0
  fi
  echo "$pids" | xargs kill 2>/dev/null || true
  sleep 1
  still="$(lsof -ti "tcp:${PORT}" -sTCP:LISTEN || true)"
  [ -n "$still" ] && { echo "$still" | xargs kill -9 2>/dev/null || true; sleep 1; }
  still="$(lsof -ti "tcp:${PORT}" -sTCP:LISTEN || true)"
  [ -n "$still" ] && fail_and_stop "port ${PORT} still occupied by pid(s) $still after kill -9"
  log_ok "freed port ${PORT} (pid(s): $(echo "$pids" | xargs))"
}

# Next allows one dev server per folder (it locks .next/dev/lock), so an older
# server from THIS checkout on another port (say 4100) makes a new start fail:
# stop it. Next 16.1 leaves the lock file empty (16.3 writes the pid in it), so
# the server is found by its working folder. Worktrees are other folders and are
# not touched. `next dev` passes the stop signal on to its child server.
folder_dev_server_pids() {
  local pid cwd
  for pid in $(pgrep -f 'next dev' || true); do
    cwd="$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')"
    [ "$cwd" = "$REPO_ROOT" ] && echo "$pid"
  done
  return 0
}

stop_folder_dev_server() {
  local pids pid
  pids="$(folder_dev_server_pids)"
  [ -n "$pids" ] || return 0
  for pid in $pids; do
    echo "  stopping this folder's older next dev server (pid $pid: $(ps -p "$pid" -o command= | sed 's/^.*next dev/next dev/'))"
    kill "$pid" 2>/dev/null || true
  done
  sleep 1
  for pid in $pids; do
    kill -0 "$pid" 2>/dev/null && { pkill -9 -P "$pid" 2>/dev/null; kill -9 "$pid" 2>/dev/null || true; }
  done
  return 0
}

# --- stop: shut down what `start` brings up, then exit ----------------------------
if [ "$COMMAND" = "stop" ]; then
  cd "$REPO_ROOT" || fail_and_stop "could not cd into $REPO_ROOT"

  log_stage "Stopping the app on port ${PORT}"
  free_port
  stop_folder_dev_server
  log_ok "stopped"
  exit 0
fi

echo -e "${YELLOW}Mode: ${MODE} · port ${PORT}${NC}"

# --- cd repo ----------------------------------------------------------------------
log_stage "Entering the repo"
cd "$REPO_ROOT" || fail_and_stop "could not cd into $REPO_ROOT"
log_ok "in $(pwd)"

# --- node and dependencies --------------------------------------------------------
# Installs only when node_modules is missing; when package-lock.json changed since
# the last install, says so rather than reinstalling on every start.
log_stage "Checking node and dependencies"
command -v node >/dev/null || fail_and_stop "node not found (install it, or nvm use)"
command -v npm >/dev/null || fail_and_stop "npm not found"
echo "  node $(node -v) · npm $(npm -v)"
if [ ! -d node_modules ]; then
  echo "  node_modules missing: running npm ci"
  npm ci || fail_and_stop "npm ci failed"
  log_ok "dependencies installed"
elif [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo -e "${YELLOW}  package-lock.json changed since the last install. Run npm ci if the app fails to start.${NC}"
else
  log_ok "dependencies in place"
fi

# --- free the port ----------------------------------------------------------------
log_stage "Freeing port ${PORT}"
free_port
stop_folder_dev_server

# --- production build (only with --prod) ------------------------------------------
if [ "$MODE" = "prod" ]; then
  log_stage "Cleaning .next and running production build"
  if rm -rf .next; then
    log_ok ".next removed"
  else
    fail_and_stop "failed to remove .next"
  fi

  if npm run build; then
    log_ok "npm run build succeeded"
  else
    fail_and_stop "npm run build failed"
  fi
fi

# --- run the app (foreground) -----------------------------------------------------
echo -e "\n${GREEN}Setup complete.${NC}"
echo "  Site:    http://localhost:${PORT}"
echo "  Console: http://localhost:${PORT}/app/dpdp-demo"

if [ "$MODE" = "prod" ]; then
  log_stage "Starting production server (next start) on http://localhost:${PORT}  (Ctrl+C to stop)"
  npm run start -- -p "$PORT"
else
  log_stage "Starting dev server (next dev) on http://localhost:${PORT}  (Ctrl+C to stop)"
  npm run dev -- -p "$PORT"
fi
