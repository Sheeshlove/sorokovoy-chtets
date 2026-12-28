import assert from 'node:assert/strict';

const own = async page => { await page.locator('#menu button', { hasText: 'Свой герой' }).click(); await page.locator('#menu button', { hasText: 'Начать' }).click(); };
const hero = (page, name) => page.locator('#menu button', { hasText: name }).click();
/** Идёт к точке по-настоящему: касанием метки, как игрок. */
const walk = async (page, id) => {
  await page.evaluate(id => {
    const w = game.world, r = w.renderer, draw = r.render;
    r.render = () => {};
    w.goTo(id);
    // картинку на время ходьбы не рисуем: без видеокарты она слишком медленная
    for (let i = 0; i < 4000 && w.target; i++) w.update(.05, true);
    r.render = draw;
  }, id);
  assert.equal(await page.evaluate(() => game.session.mode), 'scene', `не дошёл до ${id}`);
};
const jump = (page, id) => page.evaluate(id => { const p = game.session.story.points.find(x => x.id === id); game.world.place(p.x, p.z); game.session.visit(id, false); game.refresh(); }, id);

export const runs = {
  'phone: Крион, храм': async (page, t) => {
    await t.shot('phone-title');
    await hero(page, 'Крион'); await t.shot('phone-opening');
    await t.toSquare(); await t.shot('phone-square');
    await t.force(18);
    await walk(page, 'pyaty'); await t.shot('phone-talk');
    await t.click('колбасу'); await t.click('Идём вместе');
    await walk(page, 'onorina'); await t.click('арестуют'); await t.click('Ульрих'); await t.shot('phone-roll'); await t.click('Дальше'); await t.click('задержу');
    await t.toSquare();
    await jump(page, 'aerinn'); await t.click('вторую створку'); await t.click('Дальше'); await t.click('Поблагодарить'); await t.toSquare();
    await page.locator('#sheet').click(); await t.shot('phone-sheet'); await t.click('Закрыть');
    await page.locator('#wait').click(); await t.shot('phone-reading');
    await t.click('Занять место'); await t.shot('phone-plan'); await t.click('Поднять руку'); await t.click('Дальше'); await t.shot('phone-temple');
    await t.click('Обещать'); await t.click('Закончить'); await t.shot('phone-end');
    assert.equal(await page.evaluate(() => game.session.outcome), 'temple');
  },
  'desk: Пятый, бой в проходе': async (page, t) => {
    await t.shot('desk-title');
    await hero(page, 'Пятый'); await t.toSquare(); await t.shot('desk-square');
    await walk(page, 'krion'); await t.force(18); await t.click('Уронить'); await t.click('Идёмте вместе'); await t.toSquare();
    await jump(page, 'alley'); await t.shot('desk-alley'); await t.click('бочару'); await t.click('Вернуться'); await t.toSquare();
    await page.locator('#wait').click(); await t.shot('desk-reading'); await t.click('Занять место'); await t.click('Уйти в проход'); await t.click('напасть, пока'); await t.shot('desk-combat');
    for (let i = 0; i < 200 && await page.evaluate(() => game.session.combat?.result === 'going'); i++) {
      const b = page.locator('#panel .list button', { hasText: /Атаковать|Починить/ }).first();
      await (await b.count() ? b : page.locator('#panel .list button', { hasText: 'Закончить ход' })).click();
    }
    await t.shot('desk-combat-end');
    await t.click('Дальше');
    assert.equal(await t.mode(), 'scene');
    await t.shot('desk-after');
  },
  'desk: свой герой, арест и сохранение': async (page, t) => {
    await own(page); await t.toSquare();
    await page.reload(); await page.locator('#menu button', { hasText: 'Продолжить' }).click();
    assert.equal(await t.mode(), 'explore');
    // за часовней серые проходят мимо: взгляд стражи должен и появляться, и пропадать
    await page.evaluate(() => game.world.place(-82, 40));
    const seen = new Set();
    for (let i = 0; i < 90 && seen.size < 2; i++) { seen.add(await page.evaluate(() => game.world.seen)); await page.waitForTimeout(500); }
    assert.equal(seen.size, 2, 'стража должна то видеть героя, то нет');
    await t.shot('desk-chapel');
    await page.evaluate(() => { const g = game.world.guards[3].person; game.world.place(g.x + 6, g.z + 9); game.world.zoom = 14; game.world.pitch = .5; }); await t.shot('desk-guard');
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
    await page.locator('#wait').click(); await t.click('Занять место'); await t.click('читать вместе'); await t.click('Дать себя'); await t.click('Закончить');
    assert.equal(await page.evaluate(() => game.session.outcome), 'arrested');
    // вторая игра подряд начинается с чистой площади
    await t.click('заново'); await hero(page, 'Крион'); await t.toSquare();
    assert.deepEqual(await page.evaluate(() => [game.world.stage, game.session.outcome, game.world.people.onorina.object.visible, game.world.crowd[20].roams]), ['free', '', true, true]);
  },
};
