// Example lines. Station positions come from public route tables and are approximate;
// track counts, speeds and timetables are simplified.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DaiyaExamples = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const S = (id, name, km, tracks, single) => ({ id, name, km, tracks, single: !!single, vmax: 0 });

  const enoden = {
    name: 'Enoden · Fujisawa – Kamakura',
    headway: 3,
    stations: [
      S('fuj', 'Fujisawa 藤沢', 0, 1, 1), S('ish', 'Ishigami 石上', 0.6, 1, 1),
      S('yan', 'Yanagikōji 柳小路', 1.2, 1, 1), S('kug', 'Kugenuma 鵠沼', 1.9, 2, 1),
      S('sho', 'Shōnankaigankōen', 2.7, 1, 1), S('eno', 'Enoshima 江ノ島', 3.3, 2, 1),
      S('kos', 'Koshigoe 腰越', 3.9, 1, 1), S('kok', 'Kamakurakōkōmae', 4.7, 1, 1),
      S('min', 'Minegahara (loop)', 5.3, 2, 1), S('shi', 'Shichirigahama', 5.6, 1, 1),
      S('ina', 'Inamuragasaki', 6.8, 2, 1), S('gok', 'Gokurakuji 極楽寺', 7.6, 1, 1),
      S('has', 'Hase 長谷', 8.3, 2, 1), S('yui', 'Yuigahama', 8.9, 1, 1),
      S('wad', 'Wadazuka 和田塚', 9.2, 1, 1), S('kam', 'Kamakura 鎌倉', 10, 2, 0),
    ],
    trains: [
      { name: 'K', color: '#1d7a4c', from: 'fuj', to: 'kam', dep: '09:08', speed: 26, every: 14, count: 8,
        stops: { ish: .5, yan: .5, kug: .5, sho: .5, eno: 3.3, kos: .5, kok: .5, min: 1.4, shi: .5, ina: 3, gok: .5, has: 3, yui: .5, wad: .5 } },
      { name: 'F', color: '#0b5c9e', from: 'kam', to: 'fuj', dep: '09:08', speed: 26, every: 14, count: 8,
        stops: { ish: .5, yan: .5, kug: 3.3, sho: .5, eno: 1.4, kos: .5, kok: .5, min: 3, shi: .5, ina: 3, gok: .5, has: .5, yui: .5, wad: .5 } },
    ],
  };

  const madbcn = {
    name: 'Madrid – Barcelona (AV)',
    headway: 5,
    stations: [
      S('mad', 'Madrid Atocha', 0, 8), S('gua', 'Guadalajara-Yebes', 64.4, 4),
      S('cal', 'Calatayud', 221.1, 4), S('zar', 'Zaragoza-Delicias', 306.7, 6),
      S('lle', 'Lleida', 442.1, 4), S('tar', 'Camp de Tarragona', 520.9, 4),
      S('bcn', 'Barcelona Sants', 620.9, 6),
    ],
    trains: [
      { name: 'D1', color: '#0b5c9e', from: 'mad', to: 'bcn', dep: '07:00', speed: 255, every: 60, count: 5, stops: { zar: 3 } },
      { name: 'S1', color: '#1d7a4c', from: 'mad', to: 'bcn', dep: '07:15', speed: 230, every: 120, count: 2, stops: { gua: 2, cal: 2, zar: 4, lle: 3, tar: 3 } },
      { name: 'R1', color: '#8a4b08', from: 'mad', to: 'bcn', dep: '07:38', speed: 190, every: 120, count: 2, stops: { cal: 12, zar: 5, lle: 4, tar: 4 } },
      { name: 'D2', color: '#6a3d9a', from: 'bcn', to: 'mad', dep: '07:00', speed: 255, every: 60, count: 5, stops: { zar: 3 } },
      { name: 'S2', color: '#b8357a', from: 'bcn', to: 'mad', dep: '07:15', speed: 230, every: 120, count: 2, stops: { tar: 2, lle: 2, zar: 4, cal: 3, gua: 3 } },
    ],
  };
  return { madbcn, enoden };
});
