# Family games

Small games for people in the same room, played from their own computers or phones. There is no account. Each person types a name, then shares a short room code.

Right now the app is the shared room itself. Creating a room gives you a four-character code. Anyone who opens the app and enters that code shows up on every screen in the room. Closing the page removes that name.

## Run it

This project uses Node `24.22.0`, listed in `.nvmrc`.

```sh
nvm use
npm install
npm run dev
```

Vite prints two addresses:

- **Local** is for this computer, usually `http://localhost:5173/`.
- **Network** is for other devices on the same Wi-Fi, something like `http://192.168.x.x:5173/`.

On this computer, open the local address, enter a name, and choose **Create a room**. On the other device, open the network address, enter a name, type the code, and choose **Join**. Both screens should list both names.

The dev server listens on the local network so phones on your Wi-Fi can connect. It does not publish a public link. macOS may ask to allow incoming connections the first time.

How the room, the messages, and the server fit together is in [docs/README.md](docs/README.md).
