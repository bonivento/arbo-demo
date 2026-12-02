#!/usr/bin/env python3
# Servidor local SIN caché: al recargar la página siempre se ve la última versión.
# Uso: python3 herramientas/servidor-local.py [puerto=8931] [carpeta=raíz del proyecto]
import http.server, sys, os, functools
puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8931
carpeta = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Manejador(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, max-age=0')
        super().end_headers()
    def log_message(self, *a): pass
print(f'Costa Serrana en http://localhost:{puerto}/  (Ctrl+C para detener)')
http.server.ThreadingHTTPServer(('127.0.0.1', puerto), functools.partial(Manejador, directory=carpeta)).serve_forever()
