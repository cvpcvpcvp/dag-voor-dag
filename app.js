(function () {
  'use strict';
  var R = window.Rekenen;
  var SLEUTEL = 'dag-voor-dag';
  var LOKAAL = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  var DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

  /* ---------- hulpjes ---------- */
  // Maakt een element. Tekst gaat altijd als tekst naar het scherm, nooit als HTML.
  function el(naam, eig) {
    var e = document.createElement(naam);
    Object.keys(eig || {}).forEach(function (k) {
      var v = eig[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'klik') e.addEventListener('click', v);
      else if (k === 'klas') e.className = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) voeg(e, arguments[i]);
    return e;
  }
  function voeg(e, kind) {
    if (kind === null || kind === undefined || kind === false) return;
    if (Array.isArray(kind)) kind.forEach(function (k) { voeg(e, k); });
    else e.appendChild(typeof kind === 'object' ? kind : document.createTextNode(String(kind)));
  }
  var geldvorm = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
  function geld(n) { return geldvorm.format(Math.abs(n) < 0.005 ? 0 : n); }
  function aantal(n, een, meer) { return n + ' ' + (n === 1 ? een : meer); }
  function datumTekst(iso, metJaar) {
    var d = R.naarDatum(iso);
    return DAGEN[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MAANDEN[d.getUTCMonth()] + (metJaar ? ' ' + d.getUTCFullYear() : '');
  }
  function hoofdletter(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function vandaag() {
    // Alleen bij testen op de laptop kan de datum worden nagebootst.
    var proef = LOKAAL && new URLSearchParams(location.search).get('vandaag');
    if (proef) return proef;
    var d = new Date();
    return R.naarIso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
  }
  function opBeginscherm() {
    return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  }

  /* ---------- opslag ---------- */
  var gegevens = { dagen: {}, instellingen: R.schoneInstellingen(null), laatsteKopie: null };
  var leesfout = false;
  (function laad() {
    var ruw = null;
    try {
      ruw = localStorage.getItem(SLEUTEL);
      if (!ruw) return;
      var g = JSON.parse(ruw);
      gegevens.dagen = R.schoneDagen(g.dagen);
      gegevens.instellingen = R.schoneInstellingen(g.instellingen);
      gegevens.laatsteKopie = typeof g.laatsteKopie === 'string' ? g.laatsteKopie : null;
    } catch (e) {
      leesfout = true;
      // Beschadigde gegevens apart zetten in plaats van ze te overschrijven.
      try { if (ruw) localStorage.setItem(SLEUTEL + '-beschadigd', ruw); } catch (e2) { /* niets meer te doen */ }
    }
  })();
  function bewaar(nieuw) {
    try {
      localStorage.setItem(SLEUTEL, JSON.stringify(nieuw));
      gegevens = nieuw;
      return true;
    } catch (e) { return false; }
  }
  function kopieVan(wijziging) {
    return Object.assign({}, gegevens, wijziging);
  }

  /* ---------- navigatie ---------- */
  var scherm = document.getElementById('scherm');
  var balk = document.getElementById('balk');
  var melding = document.getElementById('melding');
  var nu = 'overzicht';
  var maand = 0;
  var getekendOp = vandaag();
  var meldingTimer;

  function meld(tekst) {
    clearTimeout(meldingTimer);
    melding.textContent = tekst;
    meldingTimer = setTimeout(function () { melding.textContent = ''; }, 3500);
  }
  function beginMaand() {
    var v = vandaag();
    return v < '2027-01-01' ? 0 : v > R.EINDE ? 11 : R.naarDatum(v).getUTCMonth();
  }
  function ga(naar, extra) {
    nu = naar;
    getekendOp = vandaag();
    scherm.textContent = '';
    voeg(scherm, SCHERMEN[naar](extra));
    balk.hidden = naar === 'dag';
    Array.prototype.forEach.call(balk.children, function (b) {
      if (b.dataset.naar === naar || (naar === 'herinnering' && b.dataset.naar === 'instellingen')) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    scherm.setAttribute('tabindex', '-1');
    scherm.focus({ preventScroll: true });
  }
  var ICONEN = {
    overzicht: ['M4 11l8-7 8 7', 'M6 9.5V20h12V9.5'],
    kalender: ['M4 6h16v14H4z', 'M4 10.5h16', 'M8 3.5v4', 'M16 3.5v4'],
    instellingen: ['M4 7h9', 'M17 7h3', 'M4 17h3', 'M11 17h9', 'M15 5v4', 'M9 15v4']
  };
  [['overzicht', 'Overzicht'], ['kalender', 'Kalender'], ['instellingen', 'Instellingen']].forEach(function (m) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    ICONEN[m[0]].forEach(function (d) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    balk.appendChild(el('button', { type: 'button', 'data-naar': m[0], klik: function () {
      if (m[0] === 'kalender') maand = beginMaand();
      ga(m[0]);
    } }, svg, m[1]));
  });

  /* ---------- overzicht ---------- */
  function onderdeel(titel, woord, s) {
    function regel(naam, waarde) { return el('div', { klas: 'rij' }, el('dt', {}, naam), el('dd', { klas: 'getal' }, waarde)); }
    return el('section', { klas: 'vlak onderdeel' },
      el('div', { klas: 'rij' }, el('h2', {}, titel), el('span', { klas: 'bedrag getal' }, geld(s.bespaard))),
      el('dl', {},
        regel('Dagen niet ' + woord, s.dagen),
        regel('Huidige reeks', aantal(s.reeks, 'dag', 'dagen')),
        regel('Langste reeks', aantal(s.langste, 'dag', 'dagen'))));
  }
  function schermOverzicht() {
    var v = vandaag();
    var o = R.overzicht(gegevens.dagen, gegevens.instellingen, v);
    var gemist = R.gemisteDagen(gegevens.dagen, v);
    var actie;
    if (v < R.START) {
      var nog = R.verschil(v, R.START);
      actie = el('p', { klas: 'tip' }, 'Nog ' + aantal(nog, 'dag', 'dagen') + ' tot je start op zondag 3 januari 2027. Vanaf dan kun je elke dag invullen.');
    } else if (v > R.EINDE) {
      actie = el('p', { klas: 'tip' }, '2027 is voorbij. In de kalender kun je alles teruglezen.');
    } else {
      var klaar = R.compleet(v, gegevens.dagen[v]);
      actie = el('button', { type: 'button', klas: 'knop' + (klaar ? '' : ' hoofd'), klik: function () { ga('dag', { iso: v, terug: 'overzicht' }); } },
        klaar ? 'Vandaag is ingevuld. Bekijk of wijzig' : 'Vandaag invullen');
    }
    var gemistBlok = gemist.length > 0 && el('details', { klas: 'gemist' },
      el('summary', {}, aantal(gemist.length, 'gemiste dag', 'gemiste dagen')),
      el('ul', {}, gemist.slice().reverse().map(function (iso) {
        return el('li', {}, el('button', { type: 'button', klik: function () { ga('dag', { iso: iso, terug: 'overzicht' }); } }, hoofdletter(datumTekst(iso)) + ' invullen'));
      })));
    if (gemistBlok && gemist.length <= 3) gemistBlok.open = true;

    return el('div', { klas: 'stapel' },
      leesfout && el('p', { klas: 'vlak foutregel' }, 'Je opgeslagen gegevens konden niet worden gelezen. Zet bij Instellingen je laatste reservekopie terug.'),
      !opBeginscherm() && !LOKAAL && el('p', { klas: 'tip' }, 'Zet deze app eerst op je beginscherm en open hem altijd via het icoon. Wat je hier in Safari invult, zie je daar niet terug. Tik op Deel en dan op Zet op beginscherm.'),
      el('div', { klas: 'totaal' }, el('h1', { klas: 'klein' }, 'Totaal bespaard'), el('p', { klas: 'bedrag getal' }, geld(o.totaal))),
      actie, gemistBlok,
      onderdeel('Blowen', 'geblowd', o.blow),
      onderdeel('Roken', 'gerookt', o.rook));
  }

  /* ---------- kalender ---------- */
  function merk(status, verleden) {
    if (status === 'gelukt') return el('span', { klas: 'merk goed' }, '✓');
    if (status === 'joint') return el('span', { klas: 'merk goed' }, '1');
    if (status === 'mislukt') return el('span', { klas: 'merk fout' }, '✕');
    return verleden ? el('span', { klas: 'merk gemist-merk' }, '?') : null;
  }
  function statusWoord(s) {
    return { gelukt: 'gelukt', joint: 'gelukt met 1 joint', mislukt: 'niet gelukt' }[s] || 'niet ingevuld';
  }
  function schermKalender() {
    var v = vandaag();
    var eerste = '2027-' + (maand < 9 ? '0' : '') + (maand + 1) + '-01';
    var leeg = (R.naarDatum(eerste).getUTCDay() + 6) % 7; // week begint op maandag
    var cellen = [];
    for (var i = 0; i < leeg; i++) cellen.push(el('span', {}));
    for (var iso = eerste; R.naarDatum(iso).getUTCMonth() === maand; iso = R.plusDagen(iso, 1)) cellen.push(dagCel(iso, v));

    function blader(stap) {
      return function () {
        maand += stap;
        ga('kalender');
        var knoppen = scherm.querySelectorAll('.pijl');
        var k = knoppen[stap < 0 ? 0 : 1];
        (k.disabled ? knoppen[stap < 0 ? 1 : 0] : k).focus();
      };
    }
    return el('div', { klas: 'stapel' },
      el('div', { klas: 'maandkop' },
        el('button', { type: 'button', klas: 'pijl', 'aria-label': 'Vorige maand', disabled: maand === 0, klik: blader(-1) }, '‹'),
        el('h1', { 'aria-live': 'polite' }, hoofdletter(MAANDEN[maand]) + ' 2027'),
        el('button', { type: 'button', klas: 'pijl', 'aria-label': 'Volgende maand', disabled: maand === 11, klik: blader(1) }, '›')),
      el('div', { klas: 'rooster' },
        ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(function (d) { return el('span', { klas: 'weekdag', 'aria-hidden': 'true' }, d); }),
        cellen),
      el('div', { klas: 'legenda klein' },
        el('p', {}, 'Links staat blowen, rechts roken.'),
        el('div', {}, merk('gelukt'), 'Gelukt'),
        el('div', {}, merk('joint'), 'Gelukt met 1 weekendjoint'),
        el('div', {}, merk('mislukt'), 'Niet gelukt'),
        el('div', {}, merk(null, true), 'Gemist, nog in te vullen'),
        el('div', {}, el('span', { klas: 'punt' }), 'Er staat een opmerking bij')));
  }
  function dagCel(iso, v) {
    var d = gegevens.dagen[iso];
    var mag = R.invulbaar(iso, v);
    var b = R.blowStatus(iso, d), r = R.rookStatus(iso, d);
    var opm = !!(d && d.opmerking);
    var label = datumTekst(iso) + (mag ? '. Blowen: ' + statusWoord(b) + '. Roken: ' + statusWoord(r) + '.' + (opm ? ' Met opmerking.' : '') : iso < R.START ? '. Voor de start.' : '. Nog niet in te vullen.');
    return el('button', {
      type: 'button', klas: 'dag' + (iso === v ? ' nu' : ''), disabled: !mag, 'aria-label': label, 'data-dag': iso,
      klik: function () { ga('dag', { iso: iso, terug: 'kalender' }); }
    }, String(R.naarDatum(iso).getUTCDate()),
      mag && el('span', { klas: 'merken' }, merk(b, iso < v), merk(r, iso < v)),
      opm && el('span', { klas: 'punt' }));
  }

  /* ---------- dag invullen ---------- */
  function schermDag(extra) {
    var iso = extra.iso;
    var weekend = R.isWeekend(iso);
    var oud = gegevens.dagen[iso];
    var k = { blow: oud ? oud.blow : null, joints: oud ? oud.joints : null, rook: oud ? oud.rook : null };
    var gewijzigd = false;
    var fout = el('p', { klas: 'foutregel', role: 'alert' });
    var tekst = el('textarea', { id: 'opm', maxlength: 2000, placeholder: 'Wat ging goed of fout?' });
    tekst.value = oud ? oud.opmerking : '';
    tekst.addEventListener('input', function () { gewijzigd = true; });

    var groepen = [];
    function ververs() { groepen.forEach(function (f) { f(); }); }
    function keuzes(veld, opties) {
      var knoppen = opties.map(function (o) {
        return el('button', { type: 'button', klas: 'keuze ' + o.kleur, klik: function () {
          k[veld] = o.waarde;
          if (veld === 'blow') k.joints = o.waarde === 'ja' && !weekend ? 0 : null;
          gewijzigd = true;
          fout.textContent = '';
          ververs();
        } }, o.tekst);
      });
      groepen.push(function () {
        knoppen.forEach(function (b, i) { b.setAttribute('aria-pressed', String(k[veld] === opties[i].waarde)); });
      });
      return el('div', { klas: 'twee' }, knoppen);
    }
    var jaNee = [{ waarde: 'ja', tekst: 'Ja ✅', kleur: 'ja' }, { waarde: 'nee', tekst: 'Nee ❌', kleur: 'nee' }];
    var jointsVraag = weekend && el('fieldset', { klas: 'extra' }, el('legend', {}, '0 of 1 joint?'),
      keuzes('joints', [{ waarde: 0, tekst: '0 joints', kleur: 'ja' }, { waarde: 1, tekst: '1 joint', kleur: 'ja' }]));
    if (jointsVraag) groepen.push(function () { jointsVraag.hidden = k.blow !== 'ja'; });

    function terug() {
      ga(extra.terug);
      var cel = extra.terug === 'kalender' && scherm.querySelector('[data-dag="' + iso + '"]');
      if (cel) cel.focus();
    }
    var sluit = el('button', { type: 'button', klas: 'sluit', klik: function () {
      if (gewijzigd) {
        gewijzigd = false;
        sluit.textContent = 'Toch sluiten';
        fout.textContent = 'Je wijzigingen zijn nog niet opgeslagen.';
        return;
      }
      terug();
    } }, 'Sluiten');

    function opslaan() {
      if (k.blow === null) { fout.textContent = 'Beantwoord de vraag over blowen.'; return; }
      if (weekend && k.blow === 'ja' && k.joints === null) { fout.textContent = 'Kies 0 of 1 joint.'; return; }
      if (k.rook === null) { fout.textContent = 'Beantwoord de vraag over roken.'; return; }
      var dagen = Object.assign({}, gegevens.dagen);
      dagen[iso] = { blow: k.blow, joints: k.blow === 'ja' ? k.joints : null, rook: k.rook, opmerking: tekst.value.trim() };
      if (!bewaar(kopieVan({ dagen: dagen }))) { fout.textContent = 'Opslaan is niet gelukt. Maak ruimte vrij op je iPhone en probeer het opnieuw.'; return; }
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      terug();
      meld('Opgeslagen');
    }
    var wis = oud && tweeTik('Antwoorden van deze dag wissen', 'Tik nog een keer om te wissen', function () {
      var dagen = Object.assign({}, gegevens.dagen);
      delete dagen[iso];
      if (!bewaar(kopieVan({ dagen: dagen }))) { fout.textContent = 'Wissen is niet gelukt.'; return; }
      terug();
      meld('Gewist');
    });

    var uit = el('div', { klas: 'stapel' },
      el('div', { klas: 'maandkop' }, el('h1', {}, hoofdletter(datumTekst(iso))), sluit),
      el('div', { klas: 'vlak' },
        el('fieldset', {}, el('legend', {}, weekend ? 'Is het gelukt om maximaal 1 joint te roken?' : 'Is het gelukt om niet te blowen?'), keuzes('blow', jaNee)),
        jointsVraag),
      el('div', { klas: 'vlak' },
        el('fieldset', {}, el('legend', {}, 'Is het gelukt om niet te roken?'), keuzes('rook', jaNee)),
        weekend && el('p', { klas: 'klein' }, 'Je weekendjoint telt niet als roken.')),
      el('div', {}, el('label', { 'for': 'opm' }, 'Opmerking (niet verplicht)'), tekst),
      fout,
      el('button', { type: 'button', klas: 'knop hoofd', klik: opslaan }, 'Opslaan'),
      wis);
    ververs();
    return uit;
  }
  // Knop die pas bij de tweede tik iets doet.
  function tweeTik(tekst, zeker, doe) {
    var klaar = false;
    var b = el('button', { type: 'button', klas: 'knop gevaar', klik: function () {
      if (klaar) { doe(); return; }
      klaar = true;
      b.textContent = zeker;
      setTimeout(function () { klaar = false; b.textContent = tekst; }, 4000);
    } }, tekst);
    return b;
  }

  /* ---------- instellingen ---------- */
  function schermInstellingen() {
    var perDag = {};
    function toonPerDag() {
      var i = gegevens.instellingen;
      perDag.blow.textContent = geld(i.blowPrijs / i.blowDagen);
      perDag.rook.textContent = geld(i.rookPrijs / i.rookDagen);
    }
    function veld(sleutel, naam) {
      var dagen = /Dagen$/.test(sleutel);
      var fout = el('p', { klas: 'foutregel', id: 'fout-' + sleutel, 'aria-live': 'polite' });
      var inp = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', id: sleutel, 'aria-describedby': 'fout-' + sleutel });
      function toon() {
        var w = gegevens.instellingen[sleutel];
        inp.value = dagen ? String(w).replace('.', ',') : w.toFixed(2).replace('.', ',');
      }
      toon();
      inp.addEventListener('change', function () {
        var t = inp.value.replace(/[€\s]/g, '').replace(',', '.');
        var n = /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
        if (!(n >= 0) || n > 100000 || (dagen && n === 0)) {
          fout.textContent = dagen ? 'Vul een getal in dat groter is dan 0.' : 'Vul een bedrag in, bijvoorbeeld 4,50.';
          inp.setAttribute('aria-invalid', 'true');
          return;
        }
        fout.textContent = '';
        inp.removeAttribute('aria-invalid');
        var inst = Object.assign({}, gegevens.instellingen);
        inst[sleutel] = dagen ? n : Math.round(n * 100) / 100;
        if (bewaar(kopieVan({ instellingen: inst }))) { toon(); toonPerDag(); meld('Opgeslagen'); }
        else fout.textContent = 'Opslaan is niet gelukt.';
      });
      return [el('div', { klas: 'veld' }, el('label', { 'for': sleutel }, naam), inp), fout];
    }
    var kopieFout = el('p', { klas: 'foutregel', role: 'alert' });
    var laatste = el('p', { klas: 'klein' });
    function toonLaatste() {
      laatste.textContent = gegevens.laatsteKopie ? 'Laatste kopie: ' + datumTekst(gegevens.laatsteKopie, true) + '.' : 'Je hebt nog geen reservekopie gemaakt.';
    }
    var herstel = el('div', {});
    var bestand = el('input', { type: 'file', accept: '.json,application/json', klas: 'bestand', id: 'kopiebestand', tabindex: '-1', 'aria-hidden': 'true' });
    bestand.addEventListener('change', function () {
      var f = bestand.files[0];
      bestand.value = '';
      if (!f) return;
      kopieFout.textContent = '';
      herstel.textContent = '';
      f.text().then(function (t) {
        var kopie = R.leesKopie(t);
        var n = Object.keys(kopie.dagen).length, h = Object.keys(gegevens.dagen).length;
        voeg(herstel, el('div', { klas: 'stapel extra' },
          el('p', {}, 'Deze kopie' + (kopie.gemaakt ? ' van ' + datumTekst(kopie.gemaakt, true) : '') + ' bevat ' + aantal(n, 'ingevulde dag', 'ingevulde dagen') + '. Hij vervangt alles wat nu in de app staat (' + aantal(h, 'dag', 'dagen') + ').'),
          el('button', { type: 'button', klas: 'knop hoofd', klik: function () {
            if (!bewaar({ dagen: kopie.dagen, instellingen: kopie.instellingen, laatsteKopie: kopie.gemaakt })) { kopieFout.textContent = 'Terugzetten is niet gelukt.'; return; }
            leesfout = false;
            ga('overzicht');
            meld('Reservekopie teruggezet');
          } }, 'Vervangen'),
          el('button', { type: 'button', klas: 'knop', klik: function () { herstel.textContent = ''; } }, 'Annuleren')));
      }).catch(function (e) {
        kopieFout.textContent = e && /reservekopie/.test(e.message) ? e.message : 'Het bestand kon niet worden gelezen.';
      });
    });
    function exporteer() {
      kopieFout.textContent = '';
      var v = vandaag();
      var naam = 'dag-voor-dag-' + v + '.json';
      var f = new File([R.maakKopie(gegevens.dagen, gegevens.instellingen, v)], naam, { type: 'application/json' });
      function gelukt() { bewaar(kopieVan({ laatsteKopie: v })); toonLaatste(); }
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        navigator.share({ files: [f] }).then(gelukt, function (e) {
          if (e.name !== 'AbortError') download();
        });
      } else download();
      function download() {
        var url = URL.createObjectURL(f);
        var a = el('a', { href: url, download: naam });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        gelukt();
      }
    }
    perDag.blow = el('span', { klas: 'getal' });
    perDag.rook = el('span', { klas: 'getal' });
    toonPerDag();
    toonLaatste();
    return el('div', { klas: 'stapel' },
      el('h1', {}, 'Instellingen'),
      el('section', { klas: 'vlak' }, el('h2', {}, 'Blowen'),
        veld('blowPrijs', 'Prijs van 5 gram (€)'), veld('blowDagen', 'Daar deed je zoveel dagen mee'), veld('jointPrijs', 'Kosten van 1 weekendjoint (€)'),
        el('div', { klas: 'rij perdag' }, el('span', {}, 'Oud gebruik per dag'), perDag.blow)),
      el('section', { klas: 'vlak' }, el('h2', {}, 'Roken'),
        veld('rookPrijs', 'Prijs van 1 pakje (€)'), veld('rookDagen', 'Daar deed je zoveel dagen mee'),
        el('div', { klas: 'rij perdag' }, el('span', {}, 'Oud gebruik per dag'), perDag.rook)),
      el('p', { klas: 'klein' }, 'Pas je een bedrag aan, dan wordt alles vanaf 3 januari opnieuw berekend.'),
      el('section', { klas: 'vlak stapel' }, el('h2', {}, 'Reservekopie'), laatste,
        el('div', { klas: 'twee' },
          el('button', { type: 'button', klas: 'knop', klik: exporteer }, 'Exporteren'),
          el('button', { type: 'button', klas: 'knop', klik: function () { bestand.click(); } }, 'Terugzetten')),
        bestand, kopieFout, herstel,
        el('p', { klas: 'klein' }, 'Kies bij het exporteren voor Bewaar in Bestanden. Verwijder je de app, dan ben je zonder kopie alles kwijt.')),
      el('button', { type: 'button', klas: 'knop', klik: function () { ga('herinnering'); } }, 'Herinnering om 21:00 instellen'));
  }

  /* ---------- uitleg herinnering ---------- */
  function schermHerinnering() {
    return el('div', { klas: 'stapel' },
      el('div', { klas: 'maandkop' }, el('h1', {}, 'Elke dag om 21:00'),
        el('button', { type: 'button', klas: 'sluit', klik: function () { ga('instellingen'); } }, 'Terug')),
      el('div', { klas: 'vlak' }, el('ol', { klas: 'stappen' }, [
        'Open de app Opdrachten en tik onderin op Automatisering.',
        'Tik rechtsboven op het plusje. Zie je de keuze Nieuwe persoonlijke automatisering, tik daar dan op.',
        'Kies Tijdstip en zet de tijd op 21:00.',
        'Kies bij de herhaling Dagelijks.',
        'Kies Voer onmiddellijk uit, zodat je iPhone niet eerst om toestemming vraagt. Zet Meld indien uitgevoerd uit. Tik op Volgende.',
        'Kies een nieuwe, lege automatisering en voeg een taak toe. Zoek op Toon melding en tik erop.',
        'Tik op de tekst in de melding en typ: Vul je dag in bij Dag voor dag.',
        'Tik op Gereed.'
      ].map(function (s) { return el('li', {}, s); }))),
      el('p', { klas: 'klein' }, 'Per iOS-versie kan een knop iets anders heten. Komt er een melding, open de app dan via het icoon op je beginscherm.'),
      el('p', { klas: 'klein' }, 'Zie je om 21:00 niets? Kijk bij Instellingen, Meldingen, Opdrachten of meldingen aan staan, en of een focus zoals Niet storen ze tegenhoudt.'));
  }

  var SCHERMEN = { overzicht: schermOverzicht, kalender: schermKalender, dag: schermDag, instellingen: schermInstellingen, herinnering: schermHerinnering };

  // Na middernacht of na heropenen klopt "vandaag" weer. Een half ingevulde dag blijft staan.
  function controleerDatum() {
    if (document.visibilityState === 'visible' && vandaag() !== getekendOp && (nu === 'overzicht' || nu === 'kalender')) {
      if (nu === 'kalender') maand = beginMaand();
      ga(nu);
    }
  }
  document.addEventListener('visibilitychange', controleerDatum);
  setInterval(controleerDatum, 60000);

  maand = beginMaand();
  ga('overzicht');

  if ('serviceWorker' in navigator && (!LOKAAL || /[?&]sw/.test(location.search))) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
