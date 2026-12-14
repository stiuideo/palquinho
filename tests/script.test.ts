import { expect, test } from 'vitest';
import { parseScript, reuseIds } from '../src/shared/script/parse';
import { sceneToScript } from '../src/shared/script/serialize';
import type { Command, Project } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

function proj(): Project {
  const p = createBlankProject('T');
  p.scenes.push({ id: 's2', name: 'Ajudar Ana', x: 0, y: 0, color: '#fff', commands: [] });
  p.scenes.push({ id: 's3', name: 'Palco | vazio', x: 0, y: 0, color: '#fff', commands: [] });
  p.characters = [
    { id: 'ana', name: 'Ana', color: '#f00', portrait: null, sprites: [{ expression: 'normal', asset: null }, { expression: 'sorrindo', asset: null }] },
    { id: 'bru', name: 'Bruno Lima', color: '#00f', portrait: null, sprites: [{ expression: 'normal', asset: null }] },
  ];
  p.assets = [
    { id: 'i1', kind: 'image', name: 'Sala de aula', file: 'a.png' },
    { id: 'i2', kind: 'image', name: 'Pátio', file: 'b.png' },
    { id: 'i3', kind: 'image', name: 'Pátio', file: 'c.png' }, // nome repetido
    { id: 'm1', kind: 'audio', name: 'Tema', file: 'tema.mp3' },
    { id: 'm2', kind: 'audio', name: 'Chuva', file: 'chuva.ogg' },
  ];
  p.variables = [
    { id: 'af', name: 'afinidade', type: 'number', initial: 0 },
    { id: 'aj', name: 'ajudou_ana', type: 'boolean', initial: false },
    { id: 'inv', name: 'inventario', type: 'list', initial: [] },
    { id: 'nm', name: 'nome', type: 'text', initial: '' },
  ];
  return p;
}

const ALL: Command[] = [
  { id: '1', t: 'bg', asset: 'i1', transition: 'cut', duration: 0.5 },
  { id: '2', t: 'bg', asset: 'i3', transition: 'dissolve', duration: 1.5 },
  { id: '3', t: 'bg', asset: null, transition: 'slide-left', duration: 0.5 },
  { id: '4', t: 'show', char: 'ana', expression: 'normal', x: 50, y: 0, scale: 1 },
  { id: '5', t: 'show', char: 'bru', expression: 'normal', x: 70, y: 5, scale: 1.2 },
  { id: '6', t: 'expr', char: 'ana', expression: 'sorrindo' },
  { id: '7', t: 'say', who: 'ana', text: { 'pt-BR': 'Você chegou!' } },
  { id: '8', t: 'say', who: null, text: { 'pt-BR': 'A sala estava vazia.\nOu quase.' } },
  { id: '9', t: 'say', who: null, text: { 'pt-BR': 'Ana: isto é narração' } },
  { id: '10', t: 'say', who: null, text: { 'pt-BR': '[não é comando]' } },
  { id: '11', t: 'say', who: '', text: { 'pt-BR': 'Quem disse isso?' } },
  { id: '12', t: 'say', who: 'bru', text: { 'pt-BR': 'Oi: tudo bem?' } },
  { id: '13', t: 'expr', char: 'ana', expression: '' },
  { id: '14', t: 'hide', char: 'bru' },
  { id: '15', t: 'music', action: 'play', asset: 'm1', fade: 1 },
  { id: '16', t: 'music', action: 'stop', asset: null, fade: 2 },
  { id: '17', t: 'ambient', action: 'play', asset: 'm2', fade: 0.5 },
  { id: '18', t: 'ambient', action: 'stop', asset: null, fade: 1 },
  { id: '19', t: 'sfx', asset: null },
  { id: '20', t: 'set', assign: { var: 'af', op: '+=', value: 1.5 } },
  { id: '21', t: 'set', assign: { var: 'aj', op: 'toggle' } },
  { id: '22', t: 'set', assign: { var: 'inv', op: '+=', value: 'chave de casa' } },
  { id: '23', t: 'set', assign: { var: 'nm', op: '=', value: 'Lia "a" Souza' } },
  { id: '24', t: 'if', cond: { all: [{ var: 'af', op: '>=', value: 2 }, { any: [{ var: 'aj', op: '==', value: false }, { var: 'inv', op: 'has', value: 'chave' }] }] }, then: 's3', else: 's2' },
  { id: '25', t: 'if', cond: { not: { all: [{ var: 'inv', op: '!has', value: 'mapa' }] } }, then: '', else: null },
  { id: '26', t: 'if', cond: { all: [] }, then: 's2', else: null },
  {
    id: '27', t: 'choice', options: [
      { text: { 'pt-BR': 'Ajudar' }, goto: 's2', if: { all: [{ var: 'af', op: '>=', value: 1 }] }, set: [{ var: 'aj', op: '=', value: true }, { var: 'af', op: '+=', value: 1 }] },
      { text: { 'pt-BR': 'Ir embora -> rápido' }, goto: '' },
    ],
  },
  { id: '28', t: 'choice', options: [{ text: { 'pt-BR': '' }, goto: 's3' }] },
  { id: '29', t: 'goto', scene: 's3' },
  { id: '30', t: 'fx', effect: 'shake', duration: 0.5 },
  { id: '31', t: 'fx', effect: 'fade-in', duration: 2 },
  { id: '32', t: 'curtain', kind: 'fade', duration: 1 },
  { id: '33', t: 'curtain', kind: 'wipe-right', duration: 0.8 },
  { id: '34', t: 'end' },
];

test('ida e volta: todos os tipos de comando voltam iguais', () => {
  const p = proj();
  p.scenes[0]!.commands = ALL;
  const text = sceneToScript(p, p.start);
  const r = parseScript(p, text);
  expect(r.errors).toEqual([]);
  const strip = (l: Command[]) => l.map(({ id: _id, ...rest }) => rest);
  expect(strip(r.commands)).toEqual(strip(ALL));
  // e o texto é estável (ler e escrever de novo dá o mesmo texto)
  const q = { ...p, scenes: p.scenes.map((s, i) => (i === 0 ? { ...s, commands: r.commands } : s)) };
  expect(sceneToScript(q, p.start)).toBe(text);
});

test('o texto tem a cara esperada', () => {
  const p = proj();
  p.scenes[0]!.commands = ALL;
  const lines = sceneToScript(p, p.start).split('\n');
  expect(lines).toContain('[fundo Sala de aula]');
  expect(lines).toContain('[fundo #i3 | dissolver 1,5]');
  expect(lines).toContain('[mostrar Bruno Lima, normal | x 70 y 5 escala 1,2]');
  expect(lines).toContain('Ana (sorrindo): Você chegou!');
  expect(lines).toContain('A sala estava vazia.\\nOu quase.');
  expect(lines).toContain(': Ana: isto é narração');
  expect(lines).toContain('?: Quem disse isso?');
  expect(lines).toContain('[parar música | 2s]');
  expect(lines).toContain('~ afinidade += 1,5');
  expect(lines).toContain('~ ajudou_ana alterna');
  expect(lines).toContain('[se afinidade >= 2 e (ajudou_ana == falso ou inventario tem chave) -> "Palco | vazio" | senão -> Ajudar Ana]');
  expect(lines).toContain('[se não (inventario não tem mapa) -> ?]');
  expect(lines).toContain('? Ajudar -> Ajudar Ana | se afinidade >= 1 | ~ ajudou_ana = verdadeiro; afinidade += 1');
  expect(lines).toContain('? "Ir embora -> rápido" -> ?');
  expect(lines).toContain('[cortina direita 0,8]');
  expect(lines).toContain('[fim]');
});

test('aceita variações ao escrever: sem acento, maiúsculas, ponto decimal', () => {
  const p = proj();
  const r = parseScript(p, [
    'ana (Sorrindo): oi',
    '[Musica tema | 2]',
    '[mostrar ana]',
    '[expressao Ana, normal]',
    '~afinidade+=2.5',
    '[se nao (afinidade < 1) -> ajudar ana | senao -> ?]',
    '',
    'Fulano: isto vira narração',
  ].join('\n'));
  expect(r.errors).toEqual([]);
  expect(r.commands.map((c) => c.t)).toEqual(['expr', 'say', 'music', 'show', 'expr', 'set', 'if', 'say']);
  expect(r.commands[2]).toMatchObject({ asset: 'm1', fade: 2 });
  expect(r.commands[3]).toMatchObject({ char: 'ana', expression: 'normal' });
  expect(r.commands[5]).toMatchObject({ assign: { var: 'af', op: '+=', value: 2.5 } });
  expect(r.commands[6]).toMatchObject({ then: 's2', else: '' });
  expect(r.commands[7]).toMatchObject({ who: null, text: { 'pt-BR': 'Fulano: isto vira narração' } });
  expect(r.lines).toEqual([1, 1, 2, 3, 4, 5, 6, 8]);
});

test('escolhas: linhas ? seguidas formam uma; linha em branco separa', () => {
  const p = proj();
  const r = parseScript(p, '? A -> Ajudar Ana\n? B -> ?\n\n? C -> ?');
  expect(r.commands.map((c) => (c.t === 'choice' ? c.options.length : 0))).toEqual([2, 1]);
});

test('erros dizem a linha e o motivo, e a linha não vira comando', () => {
  const p = proj();
  const bad: [string, RegExp][] = [
    ['[fundo Cozinha]', /Não existe imagem “Cozinha”/],
    ['[fundo Pátio]', /mais de um/],
    ['[mostrar Ana, chorando]', /não tem a expressão “chorando”/],
    ['Carla (feliz): oi', /Não existe o personagem “Carla”/],
    ['[voar alto]', /\[voar\] não existe/],
    ['[fim', /fechar o colchete/],
    ['~ pontos += 1', /Não existe a variável “pontos”/],
    ['~ ajudou_ana += 1', /aceita: =, alterna/],
    ['~ afinidade = muito', /não é um número/],
    ['[se afinidade tem 2 -> Ajudar Ana]', /não aceita essa comparação/],
    ['[se (afinidade > 1 -> Ajudar Ana]', /fechar o parêntese/],
    ['[se afinidade > 1 ajudou_ana == falso -> ?]', /junte regras com e \/ ou/],
    ['? Sim', /\? texto -> Cena/],
    ['[fundo Sala de aula | girar]', /Transição “girar” não existe/],
    ['[mostrar Ana | z 3]', /Posição/],
  ];
  for (const [line, msg] of bad) {
    const r = parseScript(p, `Ana: antes\n${line}`);
    expect(r.errors, line).toHaveLength(1);
    expect(r.errors[0]!.line, line).toBe(2);
    expect(r.errors[0]!.message, line).toMatch(msg);
    expect(r.commands, line).toHaveLength(1);
  }
});

test('reuseIds mantém ids e traduções onde o tipo bate na mesma posição', () => {
  const old: Command[] = [
    { id: 'a', t: 'say', who: null, text: { 'pt-BR': 'oi', en: 'hi' } },
    { id: 'b', t: 'end' },
  ];
  const next: Command[] = [
    { id: 'x', t: 'say', who: null, text: { 'pt-BR': 'olá' } },
    { id: 'y', t: 'goto', scene: '' },
  ];
  expect(reuseIds(old, next)).toEqual([
    { id: 'a', t: 'say', who: null, text: { 'pt-BR': 'olá', en: 'hi' } },
    { id: 'y', t: 'goto', scene: '' },
  ]);
});
