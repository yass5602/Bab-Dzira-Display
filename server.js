/* ============================================================
   BAB DZIRA — server.js
   Serveur local Node.js + Socket.io
   Tourne dans Termux sur la tablette serveur
 
   Installation :
     pkg install nodejs
     npm install express socket.io
     node server.js
 
   Accès :
     Interface cuistot  → http://192.168.43.1:3000/kitchen
     Interface display  → http://192.168.43.1:3000/display
     Test ping          → http://192.168.43.1:3000/ping
============================================================ */
 
const express   = require('express');
const http      = require('http');
const { Server } = require('socket.io');
const path      = require('path');
 
const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
    cors: { origin: '*' },
    pingInterval: 5000,
    pingTimeout:  10000
});
 
const PORT = 3000;
 
/* ── Servir les fichiers statiques (kitchen.html, display.html) ── */
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
 
/* ── Stations fixes ── */
var STATIONS = {
    cuisine:  { icon: 'fa-utensils' },
    boissons: { icon: 'fa-martini-glass-citrus' }
};
 
/* ── État en mémoire ── */
/*
   Une seule commande par table.
   Les stations s'y ajoutent indépendamment.
   globalStatus = "ready" quand toutes les stations sont "ready".
*/
var orders = {};
var orderCounter = 0;
 
/* ── Calcul statut global ── */
function calcGlobalStatus(order) {
    var keys = Object.keys(order.stations);
    if (keys.length === 0) return 'progress';
    return keys.every(function(k) {
        return order.stations[k].status === 'ready';
    }) ? 'ready' : 'progress';
}
 
 
/* ── Routes HTTP ── */
 
/* Ping — vérifie que le serveur répond (utilisé par l'écran config APK) */

app.get('/kitchen', function(req, res) { res.sendFile(path.join(__dirname, 'public', 'kitchen.html')); });
app.get('/display', function(req, res) { res.sendFile(path.join(__dirname, 'public', 'display.html')); });
app.get('/ping', function (req, res) {
    res.json({ ok: true, uptime: process.uptime().toFixed(0) });
});
 
/* État complet — utilisé au chargement initial des clients */
app.get('/state', function (req, res) {
    res.json({ orders: Object.values(orders) });
});
 
/* ── Socket.io ── */
io.on('connection', function (socket) {
    console.log('[+] Client connecté :', socket.id);
 
    /* Envoyer l'état complet au client qui vient de se connecter */
    socket.emit('state', { orders: Object.values(orders) });
 
    /* ── Nouvelle commande / ajout station ── */
    /*
       Payload : { table: 5, station: "cuisine" | "boissons" }
       Une seule commande par table — les stations s'y ajoutent.
    */
    socket.on('order:new', function (data) {
        var tableKey = 'table_' + data.table;
        var station  = data.station || 'cuisine';
 
        if (!orders[tableKey]) {
            /* Première station pour cette table → créer la commande */
            orderCounter++;
            orders[tableKey] = {
                id:           tableKey,
                num:          orderCounter,
                table:        data.table,
                createdAt:    Date.now(),
                globalStatus: 'progress',
                stations:     {}
            };
        }
 
        /* Ajouter ou réinitialiser la station */
        orders[tableKey].stations[station] = { status: 'progress' };
        orders[tableKey].globalStatus = calcGlobalStatus(orders[tableKey]);
 
        console.log('[NEW station]', tableKey, station);
        io.emit('order:update', orders[tableKey]);
    });
 
    /* ── Station prête ── */
    /* Payload : { table: 5, station: "cuisine" } */
    socket.on('order:ready', function (data) {
        var tableKey = 'table_' + data.table;
        var order    = orders[tableKey];
        if (!order || !order.stations[data.station]) return;
        order.stations[data.station].status = 'ready';
        order.globalStatus = calcGlobalStatus(order);
        console.log('[READY]', tableKey, data.station, '→ global:', order.globalStatus);
        io.emit('order:update', order);
    });
 
    /* ── Station remise en cours ── */
    socket.on('order:progress', function (data) {
        var tableKey = 'table_' + data.table;
        var order    = orders[tableKey];
        if (!order || !order.stations[data.station]) return;
        order.stations[data.station].status = 'progress';
        order.globalStatus = calcGlobalStatus(order);
        console.log('[PROGRESS]', tableKey, data.station);
        io.emit('order:update', order);
    });
 
    /* ── Commande retirée (servie) ── */
    socket.on('order:done', function (data) {
        var tableKey = 'table_' + data.table;
        if (!orders[tableKey]) return;
        console.log('[DONE]', tableKey);
        delete orders[tableKey];
        io.emit('order:done', { id: tableKey });
    });
 
    socket.on('disconnect', function () {
        console.log('[-] Client déconnecté :', socket.id);
    });
});
 
/* ── Détecter l'IP locale automatiquement ── */
var os = require('os');
function getLocalIP() {
    var interfaces = os.networkInterfaces();
    var candidates = [];
    Object.keys(interfaces).forEach(function(name) {
        interfaces[name].forEach(function(iface) {
            if (iface.family === 'IPv4' && !iface.internal) {
                candidates.push({ name: name, address: iface.address });
            }
        });
    });
    /* Priorité : wlan0 (WiFi) > autres */
    var wifi = candidates.find(function(c) { return c.name.startsWith('w'); });
    return wifi ? wifi.address : (candidates[0] ? candidates[0].address : '127.0.0.1');
}
 
/* ── Démarrage ── */
server.listen(PORT, '0.0.0.0', function () {
    var ip = getLocalIP();
    console.log('');
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║         BAB DZIRA — Serveur local            ║');
    console.log('╠══════════════════════════════════════════════╣');
    console.log('║                                              ║');
    console.log('║   IP détectée  →  ' + ip.padEnd(27) + '║');
    console.log('║                                              ║');
    console.log('║   Cuistot  →  http://' + ip + ':' + PORT + '/kitchen  ║');
    console.log('║   Display  →  http://' + ip + ':' + PORT + '/display  ║');
    console.log('║   Ping     →  http://' + ip + ':' + PORT + '/ping     ║');
    console.log('║                                              ║');
    console.log('╚══════════════════════════════════════════════╝');
    console.log('');
    console.log('→ Saisir cette IP dans kitchen.html et display.html');
    console.log('→ Garder ce terminal ouvert pendant tout le service');
    console.log('');
});

