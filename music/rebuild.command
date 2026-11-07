#!/bin/zsh
# Rebuilds the app so songs added to or removed from this folder show up in the big screen's music menu.
# Double-click it in Finder, or run ./music/rebuild.command from a terminal. Then refresh the big screen.
# Pass --deploy to also upload the app (and these songs) to the server.

# Finder starts this without your shell setup, so make sure Homebrew's pnpm and node can be found.
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/Library/pnpm:$PATH"

cd "${0:A:h}/.." || exit 1

if ! command -v pnpm >/dev/null; then
  echo "Can't find pnpm. Install it (brew install pnpm), then try again."
  exit 1
fi

if [[ "$1" == "--deploy" ]]; then
  pnpm deploy
else
  pnpm client:build
fi
result=$?

if (( result == 0 )); then
  echo "\nDone. Refresh the big screen to see the songs."
else
  echo "\nThe build failed (see above)."
fi
exit $result
