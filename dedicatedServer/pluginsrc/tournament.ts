console.log("init tournament");
const scoreMap: Map<string, number> = new Map();

function getScoreKey (player: import("../../app/class/game/Player"), game: import("../../app/class/game/Game")) {
    return `${idIpMap.get(game.ips[game.players.indexOf(player)])}:${player.name}`;
}

Server.on("playerJoin", (player, json) => {
    console.log("joining");
    let game: import("../../app/class/game/Game") = null;
    if (playerGameMap.has(player.id)) {
        game = playerGameMap.get(player.id);
    }
    console.log(json);
    player.name = json.appearance.playerName;
    if (!game) {
        game = gameUniques()
            .filter(v => v.players.filter(Boolean).length < 2)
            .filter(v => v.startState <= 0)
            .filter(v => {
                const ka = getScoreKey(v.players[0], v);
                const kb = `${player.ip}:${player.name}`;
                const a = scoreMap.get(ka) || 0;
                const b = scoreMap.get(kb) || 0;
                return a === b;
            })
            .sort((a, b) => a.players.filter(Boolean).length - b.players.filter(Boolean).length)[0]
        if (!game) {
            game = new Game("lan", Server);
        }
        playerGameMap.set(player.id, game);
        Server.emit("playerInitialized", player);
    }
    console.log("joining");
    const join = game.join(json.appearance, player.id);
    if (join === -1) player.socket.close(1000, "That game is already full!");
    else {
        console.write(`\b\b${json.appearance.playerName}(${player.ip}:${player.id}) has joined the game\n> `);
        player.socket.send(JSON.stringify({act: "join", index: join}));
        player.socket.send(JSON.stringify({
            act: "motd",
            motd: `Your score: ${
                scoreMap.get(`${player.ip}:${player.name}`) || 0
            }.${Array.from(scoreMap.values()).indexOf(scoreMap.get(`${player.ip}:${player.name}`) || 0) === -1? "" : ` you are ${
                Array.from(scoreMap.values())
                    .sort((a, b) => b - a)
                    .indexOf(scoreMap.get(`${player.ip}:${player.name}`) || 0) + 1
            }st place.`}`
        }));
    }
    const clientIndex = game.ips.indexOf(player.id);

    if (clientIndex === -1 && banlist.includes(player.ip)) return player.socket.close(
        1000,
        "You have been banned from this game!"
    );
});

function gameWonHandler(
    player: import("../../app/class/game/Player"),
    game: import("../../app/class/game/Game")
) {
    const scoreKey = getScoreKey(player, game);
    console.log(scoreKey);
    if (scoreMap.has(scoreKey)) {
        scoreMap.set(scoreKey, scoreMap.get(scoreKey) + 1);
    }else {
        scoreMap.set(scoreKey, 1);
    }
    console.log(scoreMap.get(scoreKey));
}

Server.on("gameWon", gameWonHandler);