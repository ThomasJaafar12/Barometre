/* Configuration et constantes partagées du Baromètre économique Urssaf · Studio PDF */
(() => {
  'use strict';

  const CAT_CHIFFRES = ['ms_mens', 'trar90', 'dpae_mens'];
  const CAT_ENTREPRISES = ['pcol', 'delai', 'dpae_all', 'trar_3h'];
  const CAT_EMPLOI = ['eff', 'pay', 'auto'];
  const ALL_INDICATORS = [...CAT_CHIFFRES, ...CAT_ENTREPRISES, ...CAT_EMPLOI];

  const IND_LABELS = {
    ms_mens: 'Masse salariale mensuelle',
    trar90: 'Impayés à 90 jours',
    dpae_mens: 'DPAE (> 1 mois)',
    pcol: 'Procédures collectives',
    delai: 'Délais de paiement',
    dpae_all: 'DPAE tous contrats',
    trar_3h: 'Impayés aux 3 horizons',
    eff: 'Effectifs salariés CVS',
    pay: 'Masse salariale CVS',
    auto: 'Auto-entrepreneurs',
  };

  const THEME_LABELS = {
    chiffres: 'Les chiffres du mois',
    entreprises: 'Santé des entreprises',
    emploi: 'Conjoncture de l’emploi',
  };

  const DEP_NACE5_LABELS = {
    'industries': 'Industrie & agroalimentaire',
    'industrie-agriculture': 'Industrie & agriculture',
    'btp': 'Construction (BTP)',
    'commerce': 'Commerce',
    'hcr': 'Hébergement-restauration',
    'autres-services': 'Autres services',
  };

  const METRO_CODES = ['11', '24', '27', '28', '32', '44', '52', '53', '75', '76', '84', '93', '94'];
  const DROM_CODES = ['01', '02', '03', '04'];

  /** Retourne les chemins d'accès configurés (surchargeable via window.BAROMETRE_STUDIO_CONFIG). */
  function getPaths() {
    const custom = globalThis.BAROMETRE_STUDIO_CONFIG || {};
    const clean = (val, fallback) => String(val || fallback).replace(/\/+$/, '');
    return {
      dataPath: clean(custom.dataPath, 'assets/data'),
      vendorPath: clean(custom.vendorPath, 'assets/vendor'),
    };
  }

  globalThis.BarometreConfig = {
    CAT_CHIFFRES,
    CAT_ENTREPRISES,
    CAT_EMPLOI,
    ALL_INDICATORS,
    IND_LABELS,
    THEME_LABELS,
    DEP_NACE5_LABELS,
    METRO_CODES,
    DROM_CODES,
    getPaths,
  };
})();
