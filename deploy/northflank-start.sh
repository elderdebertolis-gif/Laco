#!/bin/sh
set -eu
umask 077
if [ "$(id -u)" = "0" ]; then
  mkdir -p /data/documents
  chown node:node /data /data/documents
  exec su-exec node:node "$@"
fi
exec "$@"
