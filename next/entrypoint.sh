#!/bin/sh

# Add Bun and Deno to PATH
export PATH="/root/.bun/bin:/root/.deno/bin:$PATH"

# Check if running with Bun or Deno
if [ "$SCRIPT_NAME" = "start:bun" ]; then
    echo "Starting with Bun runtime..."
    bun run --bun next start
elif [ "$SCRIPT_NAME" = "start:deno" ]; then
    echo "Starting with Deno runtime..."
    deno run -A npm:next start
else
    echo "Starting with npm run $SCRIPT_NAME..."
    npm run "$SCRIPT_NAME"
fi
