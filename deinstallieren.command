#!/bin/bash
# Autostart entfernen und Server beenden. Der Ordner bleibt erhalten.
NAME="de.christbaum-express"
launchctl bootout "gui/$(id -u)/$NAME" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/$NAME.plist"
echo "Christbaum-Express beendet und aus dem Autostart entfernt."
