#!/bin/bash
# Double-click in Finder: opens in Terminal and starts the app.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
exec bash "$(dirname "${BASH_SOURCE[0]}")/start.sh"
