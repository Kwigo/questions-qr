/* Lecteur de cartes — prototype MVP (itération 1).
 * Lit un QR code imprimé sur une carte, puis lit la question à voix haute.
 * Aucune donnée n'est envoyée à un serveur. */
(() => {
  'use strict';

  const CONFIG = {
    jeu: 'mojeu',
    langue: 'fr',
    delaiSansCarte: 4000,   // ms sans QR avant le premier indice vocal
    intervalleIndice: 6000, // ms entre deux indices vocaux
    intervalleScan: 150     // ms entre deux lectures d'image
  };

  const INDICES = [
    'Rien détecté pour le moment.',
    'Tournez le téléphone légèrement.',
    'Rapprochez-vous de la carte.',
    'Éloignez-vous un peu de la carte.'
  ];

  const REGEX_ID = /^MJ1:([a-z0-9-]+):([a-z0-9-]+):([a-z]{2}):(\d{4})$/i;
  const CLE_REGLAGES = 'jeuaveugle.reglages';
  const CLE_JOURNAL = 'jeuaveugle.journal';
  const CHIFFRES = {
    zéro: '0', zero: '0', un: '1', une: '1', deux: '2', trois: '3', quatre: '4',
    cinq: '5', six: '6', sept: '7', huit: '8', neuf: '9'
  };

  const $ = (id) => document.getElementById(id);

  let questions = new Map();
  let reglages = { mode: 'malvoyant', vitesse: 1 };
  let flux = null;
  let scanEnCours = false;
  let carteActive = null;
  let debutAttente = 0;
  let dernierScan = 0;
  let dernierIndice = 0;
  let indiceCourant = 0;
  let tentatives = 0;
  let canvas, ctx;
  let reconnaissance = null;

  // ---------- Utilitaires ----------

  function statut(texte) {
    $('statut').textContent = texte;
  }

  function parle(texte, interrompre = true) {
    statut(texte);
    if (!('speechSynthesis' in window)) return;
    if (interrompre) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = 'fr-FR';
    u.rate = reglages.vitesse;
    speechSynthesis.speak(u);
  }

  function bip() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const audio = new AC();
      const o = audio.createOscillator();
      o.frequency.value = 880;
      o.connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + 0.15);
    } catch (e) { /* pas de son disponible : la vibration et la voix suffisent */ }
  }

  function vibrer() {
    // Absente sur iPhone : le retour reste sonore et vocal (F22).
    if (navigator.vibrate) navigator.vibrate([80]);
  }

  function cleCarte(q) {
    return `${q.jeu}:${q.extension}:${q.langue}:${q.numero}`;
  }

  function journal(action, extra = {}) {
    const j = JSON.parse(localStorage.getItem(CLE_JOURNAL) || '[]');
    j.push({ heure: new Date().toISOString(), action, ...extra });
    localStorage.setItem(CLE_JOURNAL, JSON.stringify(j));
  }

  // ---------- Écrans ----------

  const ECRANS = ['accueil', 'scan', 'carte', 'reglages', 'journal'];

  function montrer(nom) {
    ECRANS.forEach((e) => { $('ecran-' + e).hidden = e !== nom; });
    $('menu').hidden = nom === 'accueil';
  }

  // ---------- Réglages ----------

  function chargerReglages() {
    try {
      reglages = { ...reglages, ...JSON.parse(localStorage.getItem(CLE_REGLAGES) || '{}') };
    } catch (e) { /* réglages corrompus : valeurs par défaut */ }
    appliquerReglages();
  }

  function appliquerReglages() {
    document.documentElement.className = 'mode-' + reglages.mode;
    $('select-mode').value = reglages.mode;
    $('vitesse').value = reglages.vitesse;
  }

  function sauverReglages() {
    localStorage.setItem(CLE_REGLAGES, JSON.stringify(reglages));
  }

  // ---------- Caméra et lecture du QR ----------

  async function demarrerCamera() {
    try {
      flux = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      $('video').srcObject = flux;
      await $('video').play();
      canvas = $('canvas');
      ctx = canvas.getContext('2d', { willReadFrequently: true });
      debutAttente = performance.now();
      lancerScan();
    } catch (e) {
      journal('erreur_camera');
      parle('Caméra indisponible. Utilisez la saisie ou la dictée du numéro.');
    }
  }

  function lancerScan() {
    if (scanEnCours) return;
    scanEnCours = true;
    requestAnimationFrame(boucleScan);
  }

  function arreterScan() {
    scanEnCours = false;
  }

  function boucleScan(now) {
    if (!scanEnCours) return;
    requestAnimationFrame(boucleScan);
    if (now - dernierScan < CONFIG.intervalleScan) return;
    dernierScan = now;

    const video = $('video');
    if (video.readyState < 2 || !video.videoWidth) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = window.jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });

    if (code && code.data) {
      traiterTexte(code.data, 'camera');
    } else {
      donnerIndice(now);
    }
  }

  function donnerIndice(now) {
    if (now - debutAttente < CONFIG.delaiSansCarte) return;
    if (now - dernierIndice < CONFIG.intervalleIndice) return;
    if ('speechSynthesis' in window && speechSynthesis.speaking) return;
    dernierIndice = now;
    parle(INDICES[indiceCourant % INDICES.length], false);
    indiceCourant++;
  }

  // ---------- Traitement d'une carte ----------

  function traiterTexte(texte, source) {
    tentatives++;
    const m = REGEX_ID.exec(texte.trim());
    if (!m) {
      journal('erreur_format', { source });
      parle("Ce code n'est pas une carte de ce jeu. Essayez une autre carte.");
      return;
    }
    const [, jeu, extension, langue, numero] = m;
    if (jeu !== CONFIG.jeu) {
      journal('erreur_jeu', { source });
      parle("Cette carte n'appartient pas à ce jeu.");
      return;
    }
    if (langue.toLowerCase() !== CONFIG.langue) {
      journal('erreur_langue', { source, langue });
      parle(`Cette carte est en ${langue}. L'application est réglée sur français.`);
      return;
    }
    const q = questions.get(`${jeu}:${extension}:${langue.toLowerCase()}:${numero}`);
    if (!q) {
      journal('carte_inconnue', { source, numero });
      parle(`Carte ${numero} inconnue.`);
      return;
    }
    bip();
    vibrer();
    afficherCarte(q, source);
  }

  function afficherCarte(q, source) {
    arreterScan();
    carteActive = q;
    $('carte-titre').textContent = `Carte ${q.numero}, ${q.categorie}`;
    $('carte-question').textContent = q.question;
    montrer('carte');
    journal('carte_lue', { source, numero: q.numero, tentatives });
    tentatives = 0;
    parle(`Carte ${q.numero}. ${q.categorie}. ${q.question}`);
  }

  function carteSuivante() {
    carteActive = null;
    montrer('scan');
    debutAttente = performance.now();
    dernierIndice = 0;
    indiceCourant = 0;
    if (flux) {
      lancerScan();
      parle('Présentez la carte suivante à la caméra.');
    } else {
      demarrerCamera();
    }
  }

  // ---------- Secours : saisie et dictée ----------

  function numeroVersId(numero) {
    return `MJ1:${CONFIG.jeu}:base:${CONFIG.langue}:${numero}`;
  }

  function extraireNumero(texte) {
    const morceaux = texte.toLowerCase().split(/[\s,.;:'-]+/);
    let chiffres = '';
    for (const m of morceaux) {
      if (/^\d+$/.test(m)) chiffres += m;
      else if (CHIFFRES[m]) chiffres += CHIFFRES[m];
    }
    if (!chiffres || chiffres.length > 4) return null;
    return chiffres.padStart(4, '0');
  }

  function saisieManuelle(evt) {
    evt.preventDefault();
    const numero = $('champ-numero').value.trim();
    if (!/^\d{1,4}$/.test(numero)) {
      parle('Saisissez un numéro de un à quatre chiffres.');
      return;
    }
    journal('secours_clavier');
    traiterTexte(numeroVersId(numero.padStart(4, '0')), 'clavier');
    $('champ-numero').value = '';
    $('form-saisie').hidden = true;
  }

  function dictee() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      parle('La dictée n\'est pas disponible sur ce téléphone. Utilisez la saisie.');
      return;
    }
    parle('Dites le numéro de la carte.');
    reconnaissance = new SR();
    reconnaissance.lang = 'fr-FR';
    reconnaissance.onresult = (e) => {
      const numero = extraireNumero(e.results[0][0].transcript);
      if (!numero) {
        parle("Je n'ai pas compris le numéro. Réessayez, ou utilisez la saisie.");
        return;
      }
      journal('secours_dictee');
      traiterTexte(numeroVersId(numero), 'dictee');
    };
    reconnaissance.onerror = () => {
      parle('Dictée impossible. Utilisez la saisie au clavier.');
    };
    setTimeout(() => reconnaissance.start(), 1500);
  }

  // ---------- Journal ----------

  function majJournal() {
    const n = JSON.parse(localStorage.getItem(CLE_JOURNAL) || '[]').length;
    $('journal-nb').textContent = `${n} événement(s) enregistré(s).`;
  }

  function exporterJournal() {
    const contenu = localStorage.getItem(CLE_JOURNAL) || '[]';
    const url = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `journal-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function effacerJournal() {
    if (confirm('Effacer le journal de test ?')) {
      localStorage.removeItem(CLE_JOURNAL);
      majJournal();
    }
  }

  // ---------- Initialisation ----------

  async function chargerQuestions() {
    const r = await fetch('data/questions.json');
    const liste = await r.json();
    questions = new Map(liste.map((q) => [cleCarte(q), q]));
  }

  function brancherEvenements() {
    $('btn-demarrer').addEventListener('click', async () => {
      // Le premier geste de l'utilisateur débloque la voix du navigateur.
      montrer('scan');
      parle('Application prête. Présentez une carte à la caméra, ou utilisez la saisie du numéro.');
      await demarrerCamera();
    });

    $('btn-saisie').addEventListener('click', () => {
      $('form-saisie').hidden = false;
      $('champ-numero').focus();
    });
    $('form-saisie').addEventListener('submit', saisieManuelle);
    $('btn-dictee').addEventListener('click', dictee);

    $('btn-relire').addEventListener('click', () => {
      if (carteActive) parle(carteActive.question);
    });
    $('btn-reponse').addEventListener('click', () => {
      if (!carteActive) return;
      journal('reponse_lue', { numero: carteActive.numero });
      parle(`Réponse : ${carteActive.reponse}. Appuyez sur Carte suivante quand vous êtes prêt.`);
    });
    $('btn-suivante').addEventListener('click', carteSuivante);

    $('menu-scan').addEventListener('click', () => {
      montrer('scan');
      if (flux) lancerScan();
    });
    $('menu-reglages').addEventListener('click', () => {
      arreterScan();
      montrer('reglages');
      parle('Réglages.');
    });
    $('menu-journal').addEventListener('click', () => {
      arreterScan();
      majJournal();
      montrer('journal');
    });

    $('select-mode').addEventListener('change', (e) => {
      reglages.mode = e.target.value;
      appliquerReglages();
      sauverReglages();
    });
    $('vitesse').addEventListener('input', (e) => {
      reglages.vitesse = parseFloat(e.target.value);
      sauverReglages();
    });
    $('btn-retour-reglages').addEventListener('click', () => {
      montrer(flux ? 'scan' : 'accueil');
      if (flux) lancerScan();
    });

    $('btn-export').addEventListener('click', exporterJournal);
    $('btn-effacer').addEventListener('click', effacerJournal);
    $('btn-retour-journal').addEventListener('click', () => {
      montrer(flux ? 'scan' : 'accueil');
      if (flux) lancerScan();
    });
  }

  async function init() {
    chargerReglages();
    brancherEvenements();
    montrer('accueil');
    try {
      await chargerQuestions();
    } catch (e) {
      statut('Impossible de charger les questions.');
      journal('erreur_chargement');
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  window.addEventListener('load', init);
})();
