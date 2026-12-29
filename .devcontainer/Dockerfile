# syntax=docker/dockerfile:1

# MS devcontainers Node 26 base image (Debian 13 "trixie").
FROM mcr.microsoft.com/devcontainers/javascript-node:26

# This devcontainer targets rootless Docker, where container root maps to the
# host user (see /proc/self/uid_map). Any other container user maps to an
# unmapped sub-uid and loses access to the bind-mounted workspace and the
# passed-through USB device nodes, so stay as root.
USER root

# Align Node and npm with the versions pinned by .nvmrc (the base image ships
# Node 26.13.1 with npm 11.20.0). The explicit --prefix installs npm 12.2.3
# over the bundled npm inside the active nvm version, which is first on PATH
# via /usr/local/share/nvm/current. This also satisfies the
# @h-arnold/streonor-s15-webhid package's engines requirement.
RUN bash -c 'set -e \
    && source /usr/local/share/nvm/nvm.sh \
    && nvm install 26.15.1 \
    && nvm alias default 26.15.1 \
    && nvm use 26.15.1 \
    && npm install --global --prefix /usr/local/share/nvm/current npm@12.2.3'

# Chromium for WebHID hardware validation, plus USB diagnostic tools, the
# X11 tooling used by connect-deck.mjs to drive the native WebHID device
# chooser on a virtual display (Xvfb + xdotool; imagemagick for screenshots),
# and a color emoji font so canvas-rendered deck key images show real emojis
# instead of tofu boxes.
RUN apt-get update && export DEBIAN_FRONTEND=noninteractive \
    && apt-get install --yes --no-install-recommends \
        chromium \
        usbutils \
        xvfb \
        xdotool \
        x11-utils \
        imagemagick \
        fonts-noto-color-emoji \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Machine-wide Chromium policy that pre-grants the Streonor S15
# (vendor 5376 = 0x1500, product 12293 = 0x3005) to the dev-server origin, so
# headless sessions can enumerate the deck via navigator.hid.getDevices()
# (the driver's StreonorS15.restore() path) without the native chooser.
# Source: webhid-policy.json in this directory; see README.md. Remove the
# file from /etc/chromium/policies/managed/ to revoke the grant.
COPY webhid-policy.json /etc/chromium/policies/managed/webhid-policy.json

# Playwright MCP server, driven from .mcp.json with
# .devcontainer/playwright-mcp.config.json (system Chromium; --no-sandbox is
# required because the container runs as root). The explicit --prefix keeps
# global packages in the image's shared npm-global location (on PATH) instead
# of the active nvm version directory, so they survive future `nvm use` switches.
RUN npm install --global --prefix /usr/local/share/npm-global @playwright/mcp

ENV CHROME_BIN=/usr/bin/chromium

# Verify tool versions in a fresh shell (no nvm sourced), exactly as the
# container runtime will see them.
RUN node --version && npm --version && chromium --version && playwright-mcp --version
