# SnackSmash Multiplayer

This is a small Node.js + Express + Socket.IO web game.

## Run it locally
1. Install Node.js (LTS).
2. Open a terminal in this folder.
3. Run `npm install`
4. Run `npm start`
5. Open `http://localhost:3000`

## Put it online
Deploy this folder as a Node web service on a host that supports long-lived WebSocket connections.
- Build command: `npm install`
- Start command: `npm start`
- The host must support WebSockets and set the `PORT` environment variable.

After deployment, share the public HTTPS URL with your friend. Both players open the same URL. One creates a room and sends the six-character code; the other joins with that code.

## Notes
- This prototype supports two players per room.
- Agent battles, boss unlocks, upgrades, and coins run in the browser.
- Local progress is saved in that browser/device.
- Friend battle coins are awarded to the winning browser only.
- Room state is held in server memory. Rooms disappear if the server restarts, and this prototype is not designed for large public traffic.
- Do not add private credentials or secret keys to the public client files.
