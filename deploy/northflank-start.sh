#!/bin/sh
set -eu
umask 077
if [ "$(id -u)" = "0" ]; then
  mkdir -p /data/documents
  chown node:node /data /data/documents
  exec su -s /bin/sh -p -c 'exec "$@"' -- node sh "$@"
fi
exec "$@"
