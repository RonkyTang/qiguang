const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readText, readBuffer } = require('./paths.cjs');
const { createConfigDb } = require('../server/config-db.cjs');

const rosterRuntime = new Function(
  readText('roster.js') +
    '\nreturn { createRosterStore, ROSTER_LIMITS, residentAppearance, petAppearance, sanitizeRoster, residentAge, residentBirthdayInfo };',
)();
const dogMesh = new Function(readText('dog-model.js') + '\nreturn dogMesh;')();
const createCatWalk = new Function(readText('cat-walk.js') + '\nreturn createCatWalk;')();
const catClearance = new Function(readText('cat.js') + '\nreturn catClearance;')();
const orbit = readBuffer('orbit.js').toString();
const unpack = new Function(
  orbit.slice(orbit.indexOf('async function unpack('), orbit.indexOf('const packed =')) + 'return unpack',
)();

(async () => {
  // 1. Roster CRUD, renaming, 4-resident / 4-pet caps, primary promotion, 0-member fallback, SQLite persistence
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qiguang-roster-'));
  const dbPath = path.join(tmpDir, 'roster.sqlite');
  try {
    const db = createConfigDb(dbPath);
    const adapter = {
      load: async (scope, fallback) => db.get(scope) ?? fallback,
      save: async (scope, value) => {
        db.set(scope, value);
        return db.get(scope);
      },
    };
    const store = rosterRuntime.createRosterStore(adapter);
    await store.ready();
    assert.equal(store.residents.length, 1);
    assert.equal(store.residents[0].name, '我');
    assert.equal(store.pets.length, 1);
    assert.equal(store.pets[0].name, '灿灿');

    // Rename & restyle default resident with birthDate, bedroom, and full human features
    const refNow = new Date();
    const childYear = refNow.getFullYear() - 10;
    const childBirth = `${childYear}-01-01`;
    await store.updateResident('res-default', {
      name: '阿栖',
      gender: 'female',
      birthDate: childBirth,
      bedroom: 'guest',
      height: 142,
      build: 'slim',
      hairStyle: 'ponytail',
      hair: 'chestnut',
      skin: 'fair',
      outfit: 'navy',
      glasses: false,
    });
    assert.equal(store.residents[0].name, '阿栖');
    assert.equal(store.residents[0].gender, 'female');
    assert.equal(store.residents[0].birthDate, childBirth);
    assert.equal(store.residents[0].age, 10);
    assert.equal(store.residents[0].bedroom, 'guest');
    assert.equal(store.residents[0].height, 142);
    assert.equal(store.residents[0].build, 'slim');
    assert.equal(store.residents[0].hairStyle, 'ponytail');
    assert.equal(store.residents[0].skin, 'fair');
    assert.equal(store.residents[0].outfit, 'navy');
    assert.equal(store.residents[0].glasses, false);
    // Exact calendar age check (before vs after birthday)
    assert.equal(rosterRuntime.residentAge('2000-12-30', new Date(2026, 11, 21)), 25);
    assert.equal(rosterRuntime.residentAge('2000-12-20', new Date(2026, 11, 21)), 26);
    assert.equal(rosterRuntime.residentBirthdayInfo('2000-12-21', new Date(2026, 11, 21)).isToday, true);
    const apR = rosterRuntime.residentAppearance(store.residents[0]);
    assert(Math.abs(apR.scale - 142 / 172) < 1e-4);
    assert(apR.headScale > 1.05, 'child should have proportionally larger head ratio');
    assert(apR.widthScale < 0.85, 'slim female child should have slimmer width');
    assert.equal(apR.hairStyle, 'ponytail');
    assert.equal(apR.fem, 1);
    assert.equal(apR.glasses, false);

    // Add residents up to cap (4) and reject 5th
    const r2 = await store.addResident({ name: '妈妈', outfit: 'rose', hair: 'black', glasses: false, scale: 'petite' });
    const r3 = await store.addResident({ name: '小宇', outfit: 'sage', hair: 'honey', glasses: true, scale: 'normal' });
    await store.addResident({ name: '阿明', outfit: 'slate', hair: 'silver', glasses: false, scale: 'tall' });
    assert.equal(store.residents.length, 4);
    await assert.rejects(() => store.addResident({ name: '超限' }), /最多支持 4 位人物/);

    // Deleting primary promotes next resident
    await store.removeResident('res-default');
    assert.equal(store.residents.length, 3);
    assert.equal(store.residents[0].id, r2.id);
    assert.equal(store.residents[0].primary, true);

    // Deleting all residents is allowed (0 residents -> instant mode fallback)
    for (const r of store.residents) await store.removeResident(r.id);
    assert.equal(store.residents.length, 0);

    // Adding a resident back makes it primary
    const rBack = await store.addResident({ name: '归来', outfit: 'wine', hair: 'auburn', glasses: true, scale: 'normal' });
    assert.equal(store.residents.length, 1);
    assert.equal(store.residents[0].id, rBack.id);
    assert.equal(store.residents[0].primary, true);

    // Add cats & dogs up to cap (4) and verify species coat validation
    const dog1 = await store.addPet({ name: '旺财', species: 'dog', coat: 'shiba', size: 'normal' });
    const cat2 = await store.addPet({ name: '大橘', species: 'cat', coat: 'orange', size: 'chubby' });
    const dog2 = await store.addPet({ name: '豆豆', species: 'dog', coat: 'corgi', size: 'small' });
    assert.equal(store.pets.length, 4);
    assert.equal(dog1.species, 'dog');
    assert.equal(rosterRuntime.petAppearance(dog1).speciesId, 1);
    assert.equal(rosterRuntime.petAppearance(cat2).pattern, 1);
    assert.equal(rosterRuntime.petAppearance(dog2).scale, 0.84);
    await assert.rejects(() => store.addPet({ name: '第五只', species: 'cat' }), /最多支持 4 只宠物/);

    // Rename & switch species on pet
    await store.updatePet(cat2.id, { name: '小柴', species: 'dog', coat: 'golden', size: 'normal' });
    assert.equal(store.pets.find((p) => p.id === cat2.id).species, 'dog');
    assert.equal(store.pets.find((p) => p.id === cat2.id).coat, 'golden');

    // Verify SQLite reload restores exact custom state
    const store2 = rosterRuntime.createRosterStore(adapter);
    await store2.ready();
    assert.equal(store2.residents.length, 1);
    assert.equal(store2.residents[0].name, '归来');
    assert.equal(store2.pets.length, 4);
    assert.equal(store2.pets.find((p) => p.id === dog1.id).name, '旺财');

    // Independent resetResidents & resetPets
    await store2.resetResidents();
    assert.equal(store2.residents[0].name, '我');
    assert.equal(store2.pets.length, 4);
    await store2.resetPets();
    assert.equal(store2.pets.length, 1);
    assert.equal(store2.pets[0].name, '灿灿');
    db.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 2. Procedural 3D dogMesh() integrity check
  const dog = dogMesh();
  assert(dog.vertices instanceof Float32Array && dog.vertices.length > 5000);
  assert(dog.indices instanceof Uint32Array && dog.indices.length > 3000);
  assert.equal(dog.vertices.length % 13, 0);
  const vertCount = dog.vertices.length / 13;
  for (let i = 0; i < dog.vertices.length; i++) assert(Number.isFinite(dog.vertices[i]));
  for (let i = 0; i < dog.indices.length; i++) assert(dog.indices[i] < vertCount);
  assert(dog.shadow > 0 && dog.body > 0 && dog.full >= dog.body && dog.far > 0);

  // 3. Multi-pet perch mutual exclusion & dog perch rules (sofa/beds OK, TV stand & dining table excluded)
  const model = await unpack(readBuffer('model.gz').toString('base64'));
  const clearance = catClearance(model);
  const perchOcc = new Map();
  const catWalk = createCatWalk(() => 0.4, { free: true, clearance, perches: true, species: 'cat', perchOccupancy: perchOcc, id: 'pet-1' });
  const dogWalk = createCatWalk(() => 0.4, { free: true, clearance, perches: true, species: 'dog', perchOccupancy: perchOcc, id: 'pet-2', spawn: { x: 6.78, y: 5.75, angle: 0 } });

  assert.deepEqual(dogWalk.perches.map((p) => p.id).sort(), ['guestBed', 'masterBed', 'sofa']);
  assert.equal(dogWalk.hopToPerch('tv'), false);
  assert.equal(catWalk.hopToPerch('sofa'), true);
  catWalk.step(20);
  assert.equal(catWalk.pose.perch, '沙发上');
  // Second pet cannot claim the already-occupied sofa perch
  assert.equal(dogWalk.hopToPerch('sofa'), false);
  // Dog can hop onto guestBed cleanly
  assert.equal(dogWalk.hopToPerch('guestBed'), true);
  dogWalk.step(20);
  assert.equal(dogWalk.pose.perch, '次卧床上');

  console.log('PASS: dynamic roster CRUD/SQLite, 3D dogMesh integrity, multi-pet perch exclusion');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
