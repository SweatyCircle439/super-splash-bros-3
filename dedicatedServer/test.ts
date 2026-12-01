import ssdp from "@achingbrain/ssdp";

const bus = await ssdp();

bus.on('error', console.error);

const serviceType = 'urn:SweatyCircle439:SuperSplashBros3:Server';

const discovered:{
    name: string;
    URLBase: string;
}[] = [];

setInterval(async() => {
    for (const discovery of discovered) {
        try {
            await fetch(discovery.URLBase.replace("ssb3", "http"));
        }catch {
            discovered.splice(discovered.indexOf(discovery), 1);
            console.log(`- removed discovery: ${discovery.name}`);
        }
    }
}, 100);

for await (const service of bus.discover({ serviceType })) {
    if (service.serviceType === serviceType) {
        const discovery = {
            name: service.details.device?.friendlyName,
            URLBase: service.details.URLBase,
        }
        discovered.push(discovery);
        console.log(`+ discovered ${discovery.name}(${discovery.URLBase})`);
    }
}