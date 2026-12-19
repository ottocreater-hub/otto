# O bundle é gerado antes: `pnpm --filter @dino/egress-proxy build` (esbuild embute @dino/shared e ipaddr.js).
FROM node:22-alpine
ENV NODE_ENV=production
RUN mkdir -p /var/egress-events && chown node:node /var/egress-events
WORKDIR /app
COPY dist/main.mjs /app/main.mjs
USER node
EXPOSE 3128
CMD ["node", "/app/main.mjs"]
