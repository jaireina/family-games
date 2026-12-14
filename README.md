# Family games

Small games for people in the same room, played from their own computers or phones. There is no account. Each person types a name, then shares a short room code.

Creating a room gives you a four-character code and makes you the host. Anyone who opens the app and enters that code shows up on every screen in the room. The lobby lists the games. **Start**, which only the host sees, begins the selected one for everybody. Multiplication puts the same problems on every screen, answered from an on-screen keypad. Each problem lasts 10 seconds. The lowest total time wins. Pairs fills a 6×6 board with 18 emoji pairs, shows them briefly, then takes turns flipping two cards. Most pairs wins. Planes is a shared race on a long course: tap to take off from the ground and climb, sink if you wait after that, and the first plane to the line wins. The host can pick Level 1 or 2. When the round is over, the host can play again or send everyone back to the lobby. Someone who joins after the round has started can watch it. Closing the page removes that name from the room. Opening it again on the same device takes the earlier seat. If they leave during their turn, the others keep playing.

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

**Try a game** on the home screen plays any registered game here, with one or two local names and no room. To play together, open the local address, enter a name, and choose **Create a room**. On the other device, open the network address, enter a name, type the code, and choose **Join**. Both screens should list both names, with Multiplication chosen. **Start** on the first screen switches both into the round. After the problems, both screens show the same times.

The dev server listens on the local network so phones on your Wi-Fi can connect. It does not publish a public link. macOS may ask to allow incoming connections the first time.

How the room, the messages, and the server fit together is in [docs/README.md](docs/README.md). The phased plan is in [docs/roadmap.md](docs/roadmap.md).
