function dedicated() {
    console.log("Dedicated platform");

    return {
        argv: Promise.resolve(process.argv),
    }
}

module.exports = dedicated();