# Isolated workerd rehearsal only. No public socket, production credentials or external network.
using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
 services = [
  (name = "prism", worker = (
    compatibilityDate = "2026-12-23",
    modules = [
     (name = "edge.mjs", esModule = embed "rehearsal.mjs"),
     (name = "index.mjs", esModule = embed "host/installation/translator/index.mjs"),
     (name = "release.mjs", esModule = embed "host/installation/translator/release.mjs"),
     (name = "transport.mjs", esModule = embed "host/installation/translator/transport.mjs")
    ]
  )),
  (name = "internet", network = (
     allow = ["127.0.0.1/32", "::1/128"],
     tlsOptions = (trustBrowserCas = false, trustedCertificates = [embed "local.crt"])
  ))
 ],
 sockets = [(name = "request", address = "127.0.0.1:39043", http = (), service = "prism")]
);
