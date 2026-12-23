import type { MeetingDigest } from '@dogy/db/types/dogy.types';
import type { ParsedSegment } from './transcript-parser';

/**
 * A summary made with rules, on this machine and with no other model: the
 * terms people said most, and the sentences that sound like a request, a
 * decision or a task. It does not understand the talk. The person reviews it.
 */

const STOP = new Set(
  `a à ao aos as às o os um uma uns umas de da das do dos em na nas no nos num numa por pela pelas pelo pelos para pra pro com sem sob sobre entre até após ante desde e ou mas porém nem que quem qual quais quando onde como porque pois se então assim também já ainda só mais menos muito muita muitos muitas pouco tudo todo toda todos todas nada algo alguém ninguém algum alguma alguns algumas cada outro outra outros outras mesmo mesma eu tu ele ela nós eles elas você vocês gente me te lhe meu minha meus minhas seu sua seus suas nosso nossa nossos nossas esse essa esses essas este esta estes estas isso isto aquele aquela aquilo aqui aí ali lá não sim é são era foi ser está estão estar tá tô estava estou tem têm ter tinha temos tenho há havia vai vão vou vamos ir fui faz fazer feito fez fica ficou ficar dá dar deu pode podem poder posso podemos quer querem querer quero queremos precisa precisam preciso precisamos deve devem acho acha achar sei sabe saber falar falou fala falando disse dizer ver vê viu olha né tipo aí bom boa bem ok certo beleza obrigado obrigada pessoal dia tarde noite hoje amanhã ontem agora depois antes semana mês ano hora horas minuto minutos segunda terça quarta quinta sexta sábado domingo feira janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro dois duas três quatro cinco dez primeiro primeira próximo próxima coisa coisas parte vez vezes jeito reunião pauta dúvida pediu pedir cliente clientes começar começa equipe decidido cedo vem novo nova novos novas
  the an and or but if then so of to in on at for with without from by about as is are was were be been being am do does did have has had will would can could should shall may might must i you he she it we they me him her us them my your his its our their this that these those there here what which who when where why how not no yes just also very more most some any all each other than too now today tomorrow yesterday week month year okay right good well let lets need needs want wants think know going get got make thing things really like yeah
  el la los las un unos unas del al y pero con sin por para que quien cuando donde como si también ya más muy todo nada algo este esta esto ese esa eso yo tú él ella nosotros ellos usted ustedes su sus mi mis es son era fue ser está están hay tiene tienen vamos hacer puede quiere bueno bien hoy mañana ayer ahora semana`.split(
    /\s+/,
  ),
);
const JOIN = new Set(['de', 'do', 'da', 'dos', 'das', 'of', 'del']);

const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const capital = (text: string) =>
  text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);

export function findTopics(sentences: string[], size = 6): string[] {
  const count = new Map<
    string,
    { text: string; times: number; size: number }
  >();
  const isTerm = (word?: string) =>
    !!word && word.length > 3 && !STOP.has(word) && !/^\d+$/.test(word);
  const add = (parts: string[]) => {
    const text = parts.join(' ');
    const seen = count.get(plain(text));
    if (seen) seen.times += 1;
    else count.set(plain(text), { text, times: 1, size: parts.length });
  };
  for (const sentence of sentences) {
    // A comma ends a term.
    for (const piece of sentence.toLowerCase().split(/[,;:.!?]/)) {
      const list = words(piece);
      list.forEach((word, i) => {
        if (!isTerm(word)) return;
        add([word]);
        if (isTerm(list[i + 1])) add([word, list[i + 1]]);
        if (JOIN.has(list[i + 1]) && isTerm(list[i + 2])) {
          add([word, list[i + 1], list[i + 2]]);
        }
      });
    }
  }
  const ranked = [...count.values()]
    .filter(({ times }) => times > 1)
    .sort((a, b) => b.times * b.size - a.times * a.size);
  const topics: string[] = [];
  const used = new Set<string>();
  for (const { text } of ranked) {
    const parts = words(plain(text)).filter((word) => !JOIN.has(word));
    // "orçamento" says nothing new next to "orçamento do site".
    if (parts.some((word) => used.has(word))) continue;
    parts.forEach((word) => used.add(word));
    topics.push(capital(text));
    if (topics.length === size) break;
  }
  return topics;
}

const DEMAND =
  /(^|\s)(pediu|pediram|pede|pedem|quer|querem|queria|queriam|solicitou|solicitaram|exigiu|gostaria|gostariam|asked for|asked to|wants|requested|pidió|quiere|quieren)(?=\s)/iu;
const DECISION =
  /(^|\s)((ficou|foi|está) (decidido|combinado|definido|acertado)|decidimos|combinamos|fechamos|we decided|we agreed|decidimos)(?=[\s,])/iu;
const PERSON_TASK =
  /^(?:(?:[Aa]|[Oo]|[Tt]he)\s+)?(\p{Lu}\p{L}+(?:\s\p{Lu}\p{L}+)?)\s+(?:vai|ficou de|fica de|precisa|tem que|tem de|will|has to|needs to|va a|tiene que)\s+(.+)$/u;
const TEAM_TASK =
  /(?:^|[\s,])(?:precisamos|preciso|temos que|temos de|tenho que|a gente precisa|a gente tem que|falta|é preciso|we need to|we have to|i need to|tenemos que|hay que)\s+(.+)$/iu;
const NOT_NAMES = new Set(
  'Ele Ela Isso Isto Você Gente Cliente Equipe Pessoal Tudo Quem Aqui Agora It He She That This There Everyone Él Ella Eso'.split(
    ' ',
  ),
);

const cut = (text: string, size: number) =>
  text.length <= size ? text : `${text.slice(0, size - 1).trimEnd()}…`;

const clean = (text: string) => capital(text.trim().replace(/[.!?…\s]+$/, ''));

function lengthOf(segments: ParsedSegment[]): string {
  const first = segments.find(({ startMs }) => startMs !== null)?.startMs ?? 0;
  const last = Math.max(
    0,
    ...segments.map(({ endMs, startMs }) => endMs ?? startMs ?? 0),
  );
  const seconds = Math.round((last - first) / 1000);
  if (seconds <= 0) return '';
  return seconds < 90
    ? `${seconds} segundos`
    : `${Math.round(seconds / 60)} minutos`;
}

export function digestLocally(segments: ParsedSegment[]): MeetingDigest {
  const sentences = segments
    .map(({ text }) => text)
    .join(' ')
    .split(/(?<=[.!?…])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => words(sentence).length > 2);

  const topics = findTopics(sentences);
  const demands: string[] = [];
  const decisions: string[] = [];
  const tasks: MeetingDigest['tasks'] = [];
  for (const sentence of sentences) {
    if (sentence.endsWith('?')) continue;
    if (DECISION.test(sentence)) decisions.push(cut(clean(sentence), 300));
    else if (DEMAND.test(sentence)) demands.push(cut(clean(sentence), 300));

    const person = sentence.match(PERSON_TASK);
    if (person && !NOT_NAMES.has(person[1])) {
      tasks.push({
        title: cut(clean(person[2]), 120),
        assigneeName: person[1],
      });
      continue;
    }
    const team = sentence.match(TEAM_TASK);
    if (team && words(team[1]).length > 1) {
      tasks.push({ title: cut(clean(team[1]), 120), assigneeName: null });
    }
  }

  const length = lengthOf(segments);
  const summary = [
    `Conversa${length && ` de ${length}`}.`,
    topics.length > 0 && `Assuntos mais falados: ${topics.join(', ')}.`,
    decisions.length > 0 &&
      `Decisões:\n${decisions
        .slice(0, 10)
        .map((line) => `- ${line}`)
        .join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n');
  return {
    summary,
    topics,
    demands: demands.slice(0, 20),
    tasks: tasks.slice(0, 20),
  };
}
