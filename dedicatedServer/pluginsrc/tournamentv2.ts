const playerDataMap = new Map<string, {
    gameID: string;
    continue: boolean;
    out: boolean;
}>;
const gameMap = new Map<string, any>;
const gameMetaMap = new Map<string, {
    currentContinueTarget: number;
    acceptsNewJoins: boolean;
    over: boolean;
    wonBy?: string;
    wonByKey?: string;
    wonByColor?: number;
    ceremonialGame?: any;
    startAvailableFrom: number;
    nextGame?: any;
    startAnywayMS?: number;
}>;

function tee<T extends any>(v: T): T {
    console.log(v);
    return v;
}

function mkKey(ip: string, name:string) {
    return (config.get("keyFormat") as string)
        .replaceAll(/\{\{IP}}/g, ip)
        .replaceAll(/\{\{NAME}}/g, name);
}

function getScoreKey (player: import("../../app/class/game/Player"), game: import("../../app/class/game/Game")) {
    return mkKey(idIpMap.get(game.ips[game.players.indexOf(player)]), player.name);
}

Server.on("playerJoin", (player, json) => {
    if (banlist.includes(player.ip)) return player.socket.close(
        1000,
        "You have been banned from this server!"
    );
    let game: import("../../app/class/game/Game") = null;
    if (playerGameMap.has(player.id)) {
        game = playerGameMap.get(player.id);
    }
    let motd:string;
    player.name = player.socket.data.name = json.appearance.playerName;
    const key = mkKey(player.ip, player.name);
    console.log("key", key);
    const data = playerDataMap.get(key);
    let gid = data?.gameID;
    if (gid) {
        game = gameMap.get(gid);

        if (data.out && !gameMetaMap.get(gid).over) {
            playerGameMap.set(player.id, game);
            Server.emit("playerInitialized", player);
            // const i = game.players.indexOf(null);
            // game.players[i] = new Player({
            //     playerName: "dead players",
            //     preferredColor: 0,
            //     powerup: 0
            // }, i, Array.from({length: 8}, v => ({x: 0, y: 0})));
            return player.socket.send(JSON.stringify({act: "join", index: -1}));
        }
        if (game.winner !== null) {
            game = new Game("lan", Server);
            gameMap.set(gid, game);
        }else if (game.startState > 0) {
            const meta = gameMetaMap.get(gid);
            if (!meta.nextGame) {
                meta.nextGame = new Game("lan", Server);
            }
            game = meta.nextGame;
            motd = "Waiting for current match to end...";
            gameMetaMap.set(key, meta);
        }
        if (
            game.players.filter(Boolean).length === (gameMetaMap.get(gid).currentContinueTarget * 2) - 1
        ) Bun.sleep(3000).then(game.start.bind(game));
        else if (game.players.filter(Boolean).length > gameMetaMap.get(gid).currentContinueTarget - 1 && gameMetaMap.get(gid).startAvailableFrom === Infinity) {
            gameMetaMap.set(gid, {
                ...gameMetaMap.get(gid),
                startAvailableFrom: +new Date(),
                startAnywayMS: config.get("oldGameStartAnywayMS"),
            });
            Bun.sleep(config.get("oldGameStartAnywayMS")).then(() => {
                game.start.bind(game)();
            });
        }
    }else {
        const found = gameMap.entries().find(v =>
            v[1].startState <= 0 &&
            Array.from(playerDataMap.values()).filter(d => d.gameID === v[0]).length < 8 &&
            gameMetaMap.get(v[0])?.acceptsNewJoins
        );
        if (found) {
            gid = found[0];
            game = found[1];
            playerDataMap.set(key, {
                continue: false,
                gameID: gid,
                out: false
            });
            if (game.winner !== null) {
                game = new Game("lan", Server);
                gameMap.set(gid, game);
            }
            if (
                game.players.filter(Boolean).length === (gameMetaMap.get(gid).currentContinueTarget * 2) - 1
            ) Bun.sleep(3000).then(game.start.bind(game));
            else if (game.players.filter(Boolean).length > gameMetaMap.get(gid).currentContinueTarget - 1 && gameMetaMap.get(gid).startAvailableFrom === Infinity) {
                gameMetaMap.set(gid, {
                    ...gameMetaMap.get(gid),
                    startAvailableFrom: +new Date(),
                    startAnywayMS: config.get("newGameStartAnywayMS")
                });
                Bun.sleep(config.get("newGameStartAnywayMS")).then(() => {
                    gameMetaMap.set(gid, {
                        ...gameMetaMap.get(gid),
                        currentContinueTarget: Math.ceil(game.players.filter(Boolean).length / 2), //initially ceil
                    });
                    game.start.bind(game)();
                });
            }
        }else {
            gid = crypto.randomUUID();
            playerDataMap.set(key, {
                continue: false,
                gameID: gid,
                out: false
            });
            game = new Game("lan", Server);
            gameMap.set(gid, game);
            gameMetaMap.set(gid, {
                acceptsNewJoins: true,
                currentContinueTarget: 4,
                over: false,
                startAvailableFrom: Infinity
            });
        }
    }
    if (gameMetaMap.get(gid).over) {
        const meta = gameMetaMap.get(gid);
        game = meta.ceremonialGame;
        if (meta.wonByKey === key) {
            game.spawnCoordinates = Array.from({length: 8}, _ => ({x: 593, y: -25}));
            const index = meta.ceremonialGame.join(json.appearance, player.id);
            player.socket.send(JSON.stringify({act: "join", index}));
            let ended = false;
            Bun.sleep(3000).then(async() => {
                game.start.bind(game)();
                while (!ended) {
                    const rocket = new Rocket(index, Math.random() * 1500, 133, "u");
                    game.rockets.push(rocket);
                    Bun.sleep(1000).then(rocket.explode.bind(rocket));
                    await Bun.sleep(300);
                }
            });
            Bun.sleep(7000).then(() => {
                ended = true;
                game.endedOn = game.ping;
                game.startState = 7;
                gameMetaMap.delete(gid);
                gameMap.delete(gid);
                for (const iteratorObjectElement of playerDataMap.entries().filter(v => v[1].gameID === gid)) {
                    playerDataMap.delete(iteratorObjectElement[0]);
                }
                ended = true;
            });
        }else {
            player.socket.send(JSON.stringify({act: "join", index: -1}));
        }
        player.socket.send(JSON.stringify({act: "motd", motd: `${meta.wonBy} has won the tournament`}));
        playerGameMap.set(player.id, meta.ceremonialGame);
        return
    }
    playerGameMap.set(player.id, game);
    Server.emit("playerInitialized", player);
    let join = game.join(json.appearance, player.id);
    if (join === -1) {
        game = new Game("lan", Server);
        gameMap.set(gid, game);
        playerDataMap.set(key, {
            gameID: gid,
            continue: true,
            out: false
        });
        join = game.join(json.appearance, player.id);
    }
    console.write(`\b\b${json.appearance.playerName}(${player.ip}:${player.id}) has joined the game\n> `);
    player.socket.send(JSON.stringify({act: "join", index: join}));
    (async () => {
        while (game.startState < 1) {
            const meta = gameMetaMap.get(gid);
            const pleft = gameMetaMap.get(playerDataMap.get(key)?.gameID).currentContinueTarget -
                Array.from(
                    playerDataMap.values()
                ).filter(
                    v => v.gameID === playerDataMap.get(key)?.gameID && v.continue
                ).length;
            const requiredP = (meta.currentContinueTarget * 2) - game.players.filter(Boolean).length;
            const startAnywaySecondsLeft = Math.round((meta?.startAnywayMS - (+new Date() - meta?.startAvailableFrom)) / 1000);
            player.socket.send(JSON.stringify({
                act: "motd",
                motd: `${playerDataMap.get(key).continue ?
                        `Your through. ${pleft} more players required for next round.` :
                        pleft === 1 ? `It all depends on this moment!` : `${pleft} more chances to go through.`
            }${
                    motd || requiredP > 0?
                        `\n${
                        startAnywaySecondsLeft === Infinity ||
                        isNaN(startAnywaySecondsLeft) || startAnywaySecondsLeft < 0 ? motd || `${requiredP} more players required to start.` :
                            `Starting anyway in ${startAnywaySecondsLeft} seconds.`}` : ""}`
            }));
            await Bun.sleep(1e3);
        }
    })();
});

function gameWonHandler(
    player: import("../../app/class/game/Player"),
    game: import("../../app/class/game/Game")
) {
    const scoreKey = getScoreKey(player, game);
    console.log("sk", scoreKey);
    if (playerDataMap.has(scoreKey)) {
        const {gameID} = playerDataMap.get(scoreKey);
        const meta = gameMetaMap.get(gameID);
        if (meta.nextGame) {
            gameMap.set(gameID, meta.nextGame);
            delete meta.nextGame;
        }else {
            gameMap.set(gameID, new Game("lan", Server));
        }
        playerDataMap.set(scoreKey, {
            gameID,
            continue: true,
            out: false
        });
        meta.acceptsNewJoins = false;
        meta.startAvailableFrom = Infinity;
        if (meta.currentContinueTarget === 1) {
            return gameMetaMap.set(gameID, {
                ...gameMetaMap.get(gameID),
                over: true,
                wonBy: player.name,
                wonByKey: scoreKey,
                wonByColor: player.index,
                ceremonialGame: new Game("dummy", Server)
            });
            // return clients
            //     .filter(v => playerDataMap.get(`${v.data.ip}:${v.data.name}`)?.gameID === gameID)
            //     .map(v => {playerDataMap.delete(`${v.data.ip}:${v.data.name}`); return v;})
            //     .forEach(v => v.close(`${player.name} has won the tournament`));
        }

        if (Array.from(playerDataMap.values()).filter(v => v.gameID === gameID && v.continue).length >= meta.currentContinueTarget) {
            meta.currentContinueTarget = Math.floor(meta.currentContinueTarget / 2);
            for (const entry of playerDataMap.entries()) {
                const [pKey, pData] = entry;
                if (pData.gameID === gameID) {
                    if (!pData.continue) {
                        pData.out = true;
                        playerDataMap.set(pKey, pData);
                    }
                    pData.continue = false;
                }
            }
        }
        gameMetaMap.set(gameID, meta);
    }
}

Server.on("gameWon", gameWonHandler);