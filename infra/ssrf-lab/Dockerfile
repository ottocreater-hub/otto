# Laboratório SSRF (só testes): servidores falsos em Node sem dependências + curl/nc para o container `probe`.
FROM node:22-alpine
RUN apk add --no-cache curl netcat-openbsd openssl \
 && mkdir -p /lab/tls \
 && openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=public.dino-lab.test" \
      -keyout /lab/tls/key.pem -out /lab/tls/cert.pem 2>/dev/null \
 && chown -R node:node /lab/tls
WORKDIR /lab
COPY http-lab.mjs lab-dns.mjs ./
USER node
CMD ["node", "/lab/http-lab.mjs"]
