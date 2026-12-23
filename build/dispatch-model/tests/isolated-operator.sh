#!/usr/bin/env bash
# Linux fixture with an offline Node runner. Mount only tracked snapshots,
# immutable dependencies, runtime libraries and the two publisher inputs.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
runner=${1:?Provide the local scratch image containing Node 24 at /bin/node}
shift
[[ $# == 0 || ( $# == 1 && "$1" == --preflight ) ]]
parent=e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536
installed=d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde
printf '%s  %s\n' "$parent" build/issuer-transport.json "$installed" build/publisher-issuer-transport-bound.json | sha256sum -c -
test -x /usr/lib/chromium/chromium
modules=$(realpath -e node_modules)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
root=build/dispatch-model
git archive HEAD . >"$work/source.tar"
mounts=()
for role in g p r; do
  dir="$work/$role/$root"
  mkdir -p "$dir/node_modules"
  tar -xf "$work/source.tar" -C "$dir"
  mounts+=(-v "$work/$role:/$role:ro" -v "$modules:/$role/$root/node_modules:ro")
done
cp build/{issuer-transport,publisher-issuer-transport-bound}.json "$work/p/$root/build/"
# Use a fresh trust store. No system or user trust settings change.
cd "$work"
mkdir nss
openssl req -newkey rsa:2048 -nodes -x509 -days 1 -subj '/CN=Disposable operator CA' \
  -addext 'basicConstraints=critical,CA:TRUE' -keyout ca.key -out ca.pem 2>ca.log
openssl req -newkey rsa:2048 -nodes -subj '/CN=bridge.test' -keyout server.key -out server.csr 2>leaf.log
printf '%s\n' 'subjectAltName=DNS:bridge.test' 'basicConstraints=CA:FALSE' >extensions
openssl x509 -req -in server.csr -CA ca.pem -CAkey ca.key -CAcreateserial \
  -days 1 -extfile extensions -out server.pem
certutil -N -d sql:nss --empty-password
certutil -A -d sql:nss -n disposable -t 'C,,' -i ca.pem
for path in /lib /lib64 /usr/lib /usr/share /etc/fonts; do mounts+=(-v "$path:$path:ro"); done
for file in ca.pem server.key server.pem; do mounts+=(-v "$work/$file:/$file:ro"); done
docker run --rm --pull never --network none --add-host bridge.test:127.0.0.1 --shm-size 1g \
  "${mounts[@]}" -v "$work/nss:/test-nss:ro" \
  -e NO_PROXY=127.0.0.1,localhost,bridge.test -e no_proxy=127.0.0.1,localhost,bridge.test \
  -e PRISM_DISPOSABLE_IMAGE_SHA256="$installed" -e HOME=/root \
  -e NODE_EXTRA_CA_CERTS=/ca.pem -e CHROMIUM=/usr/lib/chromium/chromium \
  -w "/g/$root" "$runner" /bin/node --max-old-space-size=2750 tests/isolated-operator.mjs "$@"
