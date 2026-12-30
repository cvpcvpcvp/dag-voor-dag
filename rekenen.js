/* Rekenregels. Dit bestand raakt het scherm en de opslag niet aan, zodat het los te testen is.
   Datums zijn altijd teksten als "2027-01-03". */
(function (root) {
  'use strict';

  var START = '2027-01-03';
  var EINDE = '2027-12-31';

  var STANDAARD = {
    blowPrijs: 50,   // euro per 5 gram
    blowDagen: 11,   // daar deed ik zoveel dagen mee
    jointPrijs: 2,   // kosten van 1 weekendjoint
    rookPrijs: 19,   // euro per pakje van 31
    rookDagen: 7
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // UTC, zodat zomer- en wintertijd geen dag kunnen laten verspringen.
  function naarDatum(iso) {
    var d = iso.split('-');
    return new Date(Date.UTC(+d[0], +d[1] - 1, +d[2]));
  }
  function naarIso(datum) {
    return datum.getUTCFullYear() + '-' + pad(datum.getUTCMonth() + 1) + '-' + pad(datum.getUTCDate());
  }
  function plusDagen(iso, n) {
    var d = naarDatum(iso);
    d.setUTCDate(d.getUTCDate() + n);
    return naarIso(d);
  }
  function verschil(van, tot) {
    return Math.round((naarDatum(tot) - naarDatum(van)) / 86400000);
  }
  function bestaat(iso) {
    return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) && naarIso(naarDatum(iso)) === iso;
  }
  function isWeekend(iso) {
    var w = naarDatum(iso).getUTCDay();
    return w === 5 || w === 6; // vrijdag en zaterdag
  }
  function invulbaar(iso, vandaag) {
    return iso >= START && iso <= EINDE && iso <= vandaag;
  }

  // Geeft 'gelukt', 'joint' (gelukt met 1 weekendjoint), 'mislukt' of null (niet ingevuld).
  function blowStatus(iso, dag) {
    if (!dag) return null;
    if (dag.blow === 'nee') return 'mislukt';
    if (dag.blow !== 'ja') return null;
    if (!isWeekend(iso)) return 'gelukt';
    if (dag.joints === 0) return 'gelukt';
    if (dag.joints === 1) return 'joint';
    return null;
  }
  function rookStatus(iso, dag) {
    if (!dag) return null;
    return dag.rook === 'ja' ? 'gelukt' : dag.rook === 'nee' ? 'mislukt' : null;
  }
  function compleet(iso, dag) {
    return blowStatus(iso, dag) !== null && rookStatus(iso, dag) !== null;
  }

  function telOnderdeel(statusVan, perDag, jointPrijs, dagen, vandaag) {
    var uit = { bespaard: 0, dagen: 0, reeks: 0, langste: 0 };
    var laatste = vandaag < EINDE ? vandaag : EINDE;
    var gelukt = 0, joints = 0;
    for (var iso = START; iso <= laatste; iso = plusDagen(iso, 1)) {
      var s = statusVan(iso, dagen[iso]);
      if (s === 'gelukt' || s === 'joint') {
        gelukt++;
        if (s === 'joint') joints++; else uit.dagen++;
        uit.reeks++;
        if (uit.reeks > uit.langste) uit.langste = uit.reeks;
      } else if (!(s === null && iso === vandaag)) {
        uit.reeks = 0; // "nee" of gemist; vandaag nog niet ingevuld breekt niets
      }
    }
    uit.bespaard = gelukt * perDag - joints * jointPrijs;
    return uit;
  }

  function overzicht(dagen, inst, vandaag) {
    var blow = telOnderdeel(blowStatus, inst.blowPrijs / inst.blowDagen, inst.jointPrijs, dagen, vandaag);
    var rook = telOnderdeel(rookStatus, inst.rookPrijs / inst.rookDagen, 0, dagen, vandaag);
    return { blow: blow, rook: rook, totaal: blow.bespaard + rook.bespaard };
  }

  function gemisteDagen(dagen, vandaag) {
    var uit = [];
    for (var iso = START; iso <= EINDE && iso < vandaag; iso = plusDagen(iso, 1)) {
      if (!compleet(iso, dagen[iso])) uit.push(iso);
    }
    return uit;
  }

  function schoneInstellingen(ruw) {
    var uit = {};
    Object.keys(STANDAARD).forEach(function (k) {
      var v = ruw && ruw[k];
      var ok = typeof v === 'number' && isFinite(v) && v >= 0 && (!/Dagen$/.test(k) || v > 0);
      uit[k] = ok ? v : STANDAARD[k];
    });
    return uit;
  }

  function schoneDagen(ruw) {
    var uit = {};
    if (!ruw || typeof ruw !== 'object') return uit;
    Object.keys(ruw).forEach(function (iso) {
      var d = ruw[iso];
      if (!bestaat(iso) || iso < START || iso > EINDE || !d || typeof d !== 'object') return;
      var schoon = {
        blow: d.blow === 'ja' || d.blow === 'nee' ? d.blow : null,
        joints: null,
        rook: d.rook === 'ja' || d.rook === 'nee' ? d.rook : null,
        opmerking: typeof d.opmerking === 'string' ? d.opmerking : ''
      };
      if (schoon.blow === 'ja') {
        schoon.joints = !isWeekend(iso) ? 0 : (d.joints === 0 || d.joints === 1 ? d.joints : null);
      }
      if (schoon.blow || schoon.rook || schoon.opmerking) uit[iso] = schoon;
    });
    return uit;
  }

  // Leest een reservekopie. Gooit een fout als het bestand niet van deze app is.
  function leesKopie(tekst) {
    var k;
    try { k = JSON.parse(tekst); } catch (e) { throw new Error('Dit bestand is geen reservekopie van deze app.'); }
    if (!k || k.app !== 'dag-voor-dag' || !k.dagen || typeof k.dagen !== 'object') {
      throw new Error('Dit bestand is geen reservekopie van deze app.');
    }
    return { dagen: schoneDagen(k.dagen), instellingen: schoneInstellingen(k.instellingen), gemaakt: bestaat(k.gemaakt) ? k.gemaakt : null };
  }
  function maakKopie(dagen, instellingen, vandaag) {
    return JSON.stringify({ app: 'dag-voor-dag', versie: 1, gemaakt: vandaag, instellingen: instellingen, dagen: dagen }, null, 2);
  }

  root.Rekenen = {
    START: START, EINDE: EINDE, STANDAARD: STANDAARD,
    naarDatum: naarDatum, naarIso: naarIso, plusDagen: plusDagen, verschil: verschil,
    isWeekend: isWeekend, invulbaar: invulbaar,
    blowStatus: blowStatus, rookStatus: rookStatus, compleet: compleet,
    overzicht: overzicht, gemisteDagen: gemisteDagen,
    schoneInstellingen: schoneInstellingen, schoneDagen: schoneDagen,
    leesKopie: leesKopie, maakKopie: maakKopie
  };
})(this);
