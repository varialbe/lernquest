export type LabId = 'streams' | 'recursion' | 'sort' | 'references';

export interface LabCopy {
  de: string;
  en: string;
}

export interface StackFrame {
  method: string;
  values: Record<string, string>;
  phase: 'active' | 'waiting' | 'returning';
  returnValue?: number;
}

export interface HeapObject {
  id: string;
  type: string;
  values: number[];
  changedIndex?: number;
}

export interface ArraySnapshot {
  values: number[];
  activeIndices: number[];
  sortedThrough: number;
  keyValue?: number;
  shiftedIndex?: number;
  insertedIndex?: number;
}

export type StreamStage = 'source' | 'filter' | 'map' | 'output' | 'discarded';
export type StreamItemState = 'pending' | 'active' | 'discarded' | 'collected';

export interface StreamFlow {
  sourceIndex: number;
  value: number;
  inputValue?: number;
  stage: StreamStage;
  passed?: boolean;
}

export interface JavaLabStep {
  line: number;
  variables: Record<string, string>;
  stack: StackFrame[];
  heap: HeapObject[];
  array: ArraySnapshot | null;
  output: string[];
  flow: StreamFlow | null;
  streamItems?: StreamItemState[];
  explanation: LabCopy;
}

export interface PredictionQuestion {
  prompt: LabCopy;
  options: { label: LabCopy; correct: boolean }[];
  feedback: LabCopy;
}

export interface JavaLabDefinition {
  id: LabId;
  title: LabCopy;
  description: LabCopy;
  code: string[];
  steps: JavaLabStep[];
  questions: Record<number, PredictionQuestion>;
}

const copy = (de: string, en: string): LabCopy => ({ de, en });

function makeStep(data: Partial<JavaLabStep> & Pick<JavaLabStep, 'line' | 'explanation'>): JavaLabStep {
  return {
    line: data.line,
    variables: { ...(data.variables ?? {}) },
    stack: (data.stack ?? []).map((frame) => ({ ...frame, values: { ...frame.values } })),
    heap: (data.heap ?? []).map((object) => ({ ...object, values: [...object.values] })),
    array: data.array
      ? {
          ...data.array,
          values: [...data.array.values],
          activeIndices: [...data.array.activeIndices],
        }
      : null,
    output: [...(data.output ?? [])],
    flow: data.flow ? { ...data.flow } : null,
    streamItems: data.streamItems ? [...data.streamItems] : undefined,
    explanation: data.explanation,
  };
}

const question = (
  prompt: LabCopy,
  options: PredictionQuestion['options'],
  feedback: LabCopy,
): PredictionQuestion => ({ prompt, options, feedback });

export function buildStreamLab(): JavaLabDefinition {
  const code = [
    'List<Integer> result = List.of(1, 2, 3, 4).stream()',
    '    .filter(x -> x % 2 == 0)',
    '    .map(x -> x * x)',
    '    .toList();',
    'System.out.println(result);',
  ];
  const steps: JavaLabStep[] = [];
  const questions: Record<number, PredictionQuestion> = {};
  const result: number[] = [];
  const source = [1, 2, 3, 4];
  const itemStates: StreamItemState[] = source.map(() => 'pending');

  const add = (step: JavaLabStep, checkpoint?: PredictionQuestion) => {
    const index = steps.push(step) - 1;
    if (checkpoint) questions[index] = checkpoint;
  };

  add(
    makeStep({
      line: 3,
      variables: {},
      streamItems: itemStates,
      explanation: copy(
        'toList() fordert als Terminaloperation Werte an. Die sequenzielle Pipeline bearbeitet immer erst das gerade angeforderte Element.',
        'toList() requests values as a terminal operation. The sequential pipeline handles each requested element before asking for the next one.',
      ),
    }),
    question(
      copy('Was passiert, wenn toList() das erste Element anfordert?', 'What happens when toList() requests the first element?'),
      [
        { label: copy('Alle vier Werte laufen zuerst durch filter.', 'All four values go through filter first.'), correct: false },
        { label: copy('Der Wert 1 wird einzeln angefordert und geprüft.', 'The value 1 is requested and checked on its own.'), correct: true },
        { label: copy('map berechnet zuerst alle Quadrate.', 'map computes all squares first.'), correct: false },
      ],
      copy('Die Terminaloperation zieht einen Wert nach dem anderen durch die Pipeline.', 'The terminal operation pulls one value at a time through the pipeline.'),
    ),
  );

  source.forEach((value, sourceIndex) => {
    itemStates[sourceIndex] = 'active';
    add(
      makeStep({
        line: 0,
        variables: { result: `[${result.join(', ')}]`, x: String(value) },
        flow: { sourceIndex, value, stage: 'source' },
        streamItems: itemStates,
        explanation: copy(
          `Die Quelle liefert jetzt Element ${value}. Erst dieses Element wird weitergereicht.`,
          `The source now yields element ${value}. Only this element moves on.`,
        ),
      }),
    );

    const passes = value % 2 === 0;
    if (!passes) {
      itemStates[sourceIndex] = 'discarded';
    }

    add(
      makeStep({
        line: 1,
        variables: { result: `[${result.join(', ')}]`, x: String(value) },
        flow: { sourceIndex, value, stage: passes ? 'filter' : 'discarded', passed: passes },
        streamItems: itemStates,
        explanation: passes
          ? copy(`${value} % 2 == 0 ist wahr. Das Element darf zu map weiter.`, `${value} % 2 == 0 is true. The element continues to map.`)
          : copy(`${value} % 2 == 0 ist falsch. filter verwirft dieses Element; map sieht es nicht.`, `${value} % 2 == 0 is false. filter discards this element; map never sees it.`),
      }),
      value === 2
        ? question(
            copy('Was macht die Pipeline jetzt mit der 2?', 'What does the pipeline do with 2 now?'),
            [
              { label: copy('Sie wird quadriert und als 4 gesammelt.', 'It is squared and collected as 4.'), correct: true },
              { label: copy('Sie wird verworfen, weil sie gerade ist.', 'It is discarded because it is even.'), correct: false },
              { label: copy('Erst werden 3 und 4 gefiltert.', 'Values 3 and 4 are filtered first.'), correct: false },
            ],
            copy(
              '2 besteht den Filter, wird sofort zu 4 abgebildet und an die Ergebnisliste angehängt.',
              '2 passes the filter, is immediately mapped to 4, and is appended to the result list.',
            ),
          )
        : undefined,
    );

    if (passes) {
      const squared = value * value;
      add(
        makeStep({
          line: 2,
          variables: { result: `[${result.join(', ')}]`, x: String(value), mapped: String(squared) },
          flow: { sourceIndex, value: squared, inputValue: value, stage: 'map' },
          streamItems: itemStates,
          explanation: copy(
            `map berechnet ${value} * ${value} = ${squared}. Danach wird erst das nächste Quellelement angefordert.`,
            `map computes ${value} * ${value} = ${squared}. Only then is the next source element requested.`,
          ),
        }),
      );
      result.push(squared);
      itemStates[sourceIndex] = 'collected';
      add(
        makeStep({
          line: 3,
          variables: { result: `[${result.join(', ')}]`, x: String(value) },
          flow: { sourceIndex, value: squared, stage: 'output' },
          streamItems: itemStates,
          explanation: copy(
            `${squared} wird an die Ergebnisliste angehängt. Die Pipeline setzt danach mit dem nächsten Element fort.`,
            `${squared} is appended to the result list. The pipeline then continues with the next element.`,
          ),
        }),
      );
      if (value === 2) {
        add(
          makeStep({
            line: 3,
            variables: { result: `[${result.join(', ')}]` },
            streamItems: itemStates,
            explanation: copy(
              'Das Ergebnis enthält jetzt [4]. Als Nächstes fordert die Terminaloperation genau das nächste Quellelement an.',
              'The result now contains [4]. Next, the terminal operation requests just the next source element.',
            ),
          }),
          question(
            copy('Welches Element wird als Nächstes bearbeitet?', 'Which element is processed next?'),
            [
              { label: copy('3; es durchläuft filter, bevor 4 angefordert wird.', '3; it passes through filter before 4 is requested.'), correct: true },
              { label: copy('4; alle filter-Aufrufe laufen in einem Block.', '4; all filter calls run as one batch.'), correct: false },
              { label: copy('Die Pipeline beginnt wieder bei 1.', 'The pipeline starts again at 1.'), correct: false },
            ],
            copy(
              'Die Verarbeitung ist elementweise: Nach 2 folgt 3, das filter verwirft.',
              'Processing is element by element: 3 follows 2, and filter discards it.',
            ),
          ),
        );
      }
    }
  });

  add(
    makeStep({
      line: 4,
      variables: { result: `[${result.join(', ')}]` },
      output: [`[${result.join(', ')}]`],
      streamItems: itemStates,
      explanation: copy(
        'Die Quelle ist vollständig verarbeitet. toList() liefert [4, 16]; die Ausgabe zeigt genau diese Liste.',
        'The source is exhausted. toList() returns [4, 16], and that list is printed.',
      ),
    }),
  );

  return {
    id: 'streams',
    title: copy('Streams', 'Streams'),
    description: copy('Elemente wandern einzeln durch filter, map und toList.', 'Elements move one at a time through filter, map, and toList.'),
    code,
    steps,
    questions,
  };
}

interface MutableFrame {
  n: number;
  phase: StackFrame['phase'];
  result?: number;
}

export function buildRecursionLab(): JavaLabDefinition {
  const code = [
    'class Demo {',
    '    static int fak(int n) {',
    '        if (n <= 1) return 1;',
    '        return n * fak(n - 1);',
    '    }',
    '    public static void main(String[] args) {',
    '        int result = fak(4);',
    '        System.out.println(result);',
    '    }',
    '}',
  ];
  const steps: JavaLabStep[] = [];
  const questions: Record<number, PredictionQuestion> = {};
  const frames: MutableFrame[] = [];

  const add = (
    line: number,
    explanation: LabCopy,
    variables: Record<string, string> = {},
    checkpoint?: PredictionQuestion,
    output: string[] = [],
  ) => {
    const snapshot = makeStep({
      line,
      variables,
      stack: frames.map((frame) => ({
        method: `fak(${frame.n})`,
        values: { n: String(frame.n) },
        phase: frame.phase,
        returnValue: frame.result,
      })),
      explanation,
      output,
    });
    const index = steps.push(snapshot) - 1;
    if (checkpoint) questions[index] = checkpoint;
  };

  add(
    6,
    copy(
      'main startet und ruft fak(4) auf. Gleich entsteht der erste Stackframe für diesen Aufruf.',
      'main starts and calls fak(4). The first stack frame for this call is about to be created.',
    ),
  );

  const evaluate = (n: number): number => {
    frames.push({ n, phase: 'active' });
    add(
      1,
      copy(
        `Aufruf fak(${n}): Ein neuer Stackframe speichert den Parameter n = ${n}.`,
        `Call fak(${n}): a new stack frame stores the parameter n = ${n}.`,
      ),
      { n: String(n) },
    );

    const baseCase = n <= 1;
    add(
      2,
      baseCase
        ? copy(`n = ${n}; der Basisfall n <= 1 ist wahr. Es folgt return 1.`, `n = ${n}; the base case n <= 1 is true. The method returns 1.`)
        : copy(
            `n = ${n}; der Basisfall n <= 1 ist falsch. Der aktuelle Frame wartet auf den rekursiven Aufruf.`,
            `n = ${n}; the base case n <= 1 is false. This frame waits for the recursive call.`,
          ),
      { n: String(n) },
      baseCase
        ? question(
            copy('Was gibt fak(1) zurück?', 'What does fak(1) return?'),
            [
              { label: copy('1; der Basisfall beendet die Rekursion.', '1; the base case ends the recursion.'), correct: true },
              { label: copy('0; die Methode multipliziert nicht weiter.', '0; the method stops multiplying.'), correct: false },
            ],
            copy(
              'Der Basisfall gibt 1 zurück. Die wartenden Frames können nun von innen nach außen weiterrechnen.',
              'The base case returns 1. The waiting frames can now continue from the inside out.',
            ),
          )
        : undefined,
    );

    if (baseCase) {
      const current = frames[frames.length - 1]!;
      current.phase = 'returning';
      current.result = 1;
      add(
        2,
        copy('fak(1) gibt 1 zurück. Sein Stackframe wird entfernt.', 'fak(1) returns 1. Its stack frame is removed.'),
        { n: String(n), result: '1' },
      );
      frames.pop();
      return 1;
    }

    frames[frames.length - 1]!.phase = 'waiting';
    add(
      3,
      copy(
        `fak(${n}) ruft fak(${n - 1}) auf und bleibt als wartender Frame im Stack.`,
        `fak(${n}) calls fak(${n - 1}) and remains on the stack as a waiting frame.`,
      ),
      { n: String(n) },
      n === 4
        ? question(
            copy('Welche Methode wird als Nächstes aufgerufen?', 'Which method call happens next?'),
            [
              { label: copy('fak(3), weil 4 größer als 1 ist.', 'fak(3), because 4 is greater than 1.'), correct: true },
              { label: copy('fak(4) erneut.', 'fak(4) again.'), correct: false },
              { label: copy('Sofort die Rückgabe 24.', 'The final return value 24 immediately.'), correct: false },
            ],
            copy(
              'Der Basisfall greift nicht. fak(4) wartet auf fak(3), also fak(n - 1).',
              'The base case does not apply. fak(4) waits for fak(3), which is fak(n - 1).',
            ),
          )
        : undefined,
    );
    const childResult = evaluate(n - 1);
    const result = n * childResult;
    const frame = frames[frames.length - 1]!;
    frame.phase = 'returning';
    frame.result = result;
    add(
      3,
      copy(
        `Der Kindaufruf liefert ${childResult}; ${n} * ${childResult} = ${result}. fak(${n}) gibt ${result} zurück.`,
        `The child call returns ${childResult}; ${n} * ${childResult} = ${result}. fak(${n}) returns ${result}.`,
      ),
      { n: String(n), childResult: String(childResult), result: String(result) },
    );
    frames.pop();
    return result;
  };

  const finalResult = evaluate(4);
  add(
    6,
    copy(
      'Der Aufrufstack ist abgebaut. main übernimmt result = 24.',
      'The call stack has unwound. main stores result = 24.',
    ),
    { result: String(finalResult) },
  );
  add(
    7,
    copy('System.out.println gibt den berechneten Wert 24 aus.', 'System.out.println prints the computed value 24.'),
    { result: String(finalResult) },
    undefined,
    [String(finalResult)],
  );

  return {
    id: 'recursion',
    title: copy('Rekursion', 'Recursion'),
    description: copy('fak(4) baut Stackframes auf und rechnet sie rückwärts ab.', 'fak(4) builds stack frames and resolves them in reverse order.'),
    code,
    steps,
    questions,
  };
}

export function buildSortLab(): JavaLabDefinition {
  const code = [
    'int[] a = {7, 2, 5, 1};',
    'for (int i = 1; i < a.length; i++) {',
    '    int key = a[i];',
    '    int j = i - 1;',
    '    while (j >= 0 && a[j] > key) {',
    '        a[j + 1] = a[j];',
    '        j--;',
    '    }',
    '    a[j + 1] = key;',
    '}',
    'System.out.println(Arrays.toString(a));',
  ];
  const steps: JavaLabStep[] = [];
  const questions: Record<number, PredictionQuestion> = {};
  const values = [7, 2, 5, 1];
  let sortedThrough = 0;

  const add = (
    line: number,
    explanation: LabCopy,
    options: {
      activeIndices?: number[];
      variables?: Record<string, string>;
      keyValue?: number;
      shiftedIndex?: number;
      insertedIndex?: number;
      output?: string[];
      checkpoint?: PredictionQuestion;
    } = {},
  ) => {
    const index =
      steps.push(
        makeStep({
          line,
          variables: options.variables ?? {},
          array: {
            values,
            activeIndices: options.activeIndices ?? [],
            sortedThrough,
            keyValue: options.keyValue,
            shiftedIndex: options.shiftedIndex,
            insertedIndex: options.insertedIndex,
          },
          output: options.output ?? [],
          explanation,
        }),
      ) - 1;
    if (options.checkpoint) questions[index] = options.checkpoint;
  };

  add(
    0,
    copy(
      'Das Eingabearray ist [7, 2, 5, 1]. Das erste Element bildet bereits ein sortiertes Präfix.',
      'The input array is [7, 2, 5, 1]. Its first element is already a sorted prefix.',
    ),
  );

  for (let i = 1; i < values.length; i++) {
    add(1, copy(`Die nächste Einfügestelle beginnt bei i = ${i}.`, `The next insertion starts at i = ${i}.`), {
      activeIndices: [i],
      variables: { i: String(i) },
    });

    const key = values[i]!;
    add(
      2,
      copy(`key speichert ${key}, bevor Werte im Array nach rechts rücken.`, `key stores ${key} before values shift to the right.`),
      {
        activeIndices: [i],
        variables: { i: String(i), key: String(key) },
        keyValue: key,
      },
    );

    let j = i - 1;
    add(
      3,
      copy(`j startet links vom key bei Index ${j}.`, `j starts immediately to the left of key at index ${j}.`),
      {
        activeIndices: [j, i],
        variables: { i: String(i), key: String(key), j: String(j) },
        keyValue: key,
      },
    );

    while (j >= 0 && values[j]! > key) {
      const checkpoint =
        i === 1 && j === 0
          ? question(
              copy('Was passiert mit der 7, bevor key = 2 eingefügt wird?', 'What happens to 7 before key = 2 is inserted?'),
              [
                { label: copy('Sie wird nach rechts kopiert; links entsteht eine freie Stelle.', 'It is copied one place right, leaving a free slot on the left.'), correct: true },
                { label: copy('Sie wird aus dem Array gelöscht.', 'It is removed from the array.'), correct: false },
                { label: copy('key wird sofort an Index 1 geschrieben.', 'key is written to index 1 immediately.'), correct: false },
              ],
              copy(
                'Insertion Sort verschiebt größere Werte nach rechts und setzt key anschließend in die Lücke.',
                'Insertion Sort shifts larger values right, then places key in the gap.',
              ),
            )
          : undefined;

      add(
        4,
        copy(`Vergleich: ${values[j]} > ${key}. Das größere Element muss nach rechts rücken.`, `Comparison: ${values[j]} > ${key}. The larger element must shift right.`),
        {
          activeIndices: [j, j + 1],
          variables: { i: String(i), key: String(key), j: String(j) },
          keyValue: key,
          checkpoint,
        },
      );

      values[j + 1] = values[j]!;
      add(
        5,
        copy(`${values[j + 1]} wird von Index ${j} nach Index ${j + 1} kopiert.`, `${values[j + 1]} is copied from index ${j} to index ${j + 1}.`),
        {
          activeIndices: [j, j + 1],
          variables: { i: String(i), key: String(key), j: String(j) },
          keyValue: key,
          shiftedIndex: j + 1,
        },
      );

      j--;
      add(
        6,
        copy(
          `j wird auf ${j} verringert; die Suche läuft im sortierten Präfix weiter nach links.`,
          `j decreases to ${j}; the search continues left through the sorted prefix.`,
        ),
        {
          activeIndices: j >= 0 ? [j, j + 1] : [0],
          variables: { i: String(i), key: String(key), j: String(j) },
          keyValue: key,
        },
      );
    }

    const insertCheckpoint =
      i === 2
        ? question(
            copy('Wo wird key = 5 jetzt eingesetzt?', 'At which index is key = 5 inserted now?'),
            [
              { label: copy('An Index 1 (j + 1), rechts von der 2.', 'At index 1 (j + 1), right after 2.'), correct: true },
              { label: copy('An Index 0, ganz links.', 'At index 0, on the far left.'), correct: false },
              { label: copy('An Index 2, weil dort das Original stand.', 'At index 2, where it originally sat.'), correct: false },
            ],
            copy(
              'Da 2 > 5 falsch ist, endet die Schleife bei j = 0; key kommt nach Index j + 1 = 1.',
              'Since 2 > 5 is false, the loop stops at j = 0; key goes into index j + 1 = 1.',
            ),
          )
        : undefined;

    add(
      4,
      j < 0
        ? copy('j ist kleiner als 0. Die linke Seite der &&-Bedingung stoppt den Zugriff auf das Array.', 'j is less than 0. The left side of && prevents another array access.')
        : copy(`${values[j]} > ${key} ist falsch. Die passende Stelle liegt direkt rechts von j.`, `${values[j]} > ${key} is false. The insertion point is just to the right of j.`),
      {
        activeIndices: j >= 0 ? [j, j + 1] : [0],
        variables: { i: String(i), key: String(key), j: String(j) },
        keyValue: key,
        checkpoint: insertCheckpoint,
      },
    );

    values[j + 1] = key;
    sortedThrough = i;
    add(
      8,
      copy(
        `key = ${key} wird in die freie Stelle an Index ${j + 1} eingesetzt. Das Präfix bis ${i} ist jetzt sortiert.`,
        `key = ${key} is inserted into the free slot at index ${j + 1}. The prefix through ${i} is now sorted.`,
      ),
      {
        activeIndices: [j + 1],
        variables: { i: String(i), key: String(key), j: String(j) },
        insertedIndex: j + 1,
      },
    );
  }

  add(10, copy('Das Array ist aufsteigend sortiert. Die Ausgabe schreibt [1, 2, 5, 7].', 'The array is sorted in ascending order. The program prints [1, 2, 5, 7].'), {
    output: [`[${values.join(', ')}]`],
  });

  return {
    id: 'sort',
    title: copy('Sortieren', 'Sorting'),
    description: copy('Insertion Sort verschiebt größere Werte und erweitert ein sortiertes Präfix.', 'Insertion Sort shifts larger values to grow a sorted prefix.'),
    code,
    steps,
    questions,
  };
}

export function buildReferencesLab(): JavaLabDefinition {
  const code = [
    'int[] first = {2, 5, 8};',
    'int[] second = first;',
    'second[1] = 42;',
    'System.out.println(first[1]);',
  ];
  const steps: JavaLabStep[] = [];
  const questions: Record<number, PredictionQuestion> = {};
  const values = [2, 5, 8];
  const first = 'ref #1';
  let second: string | undefined;

  const add = (
    line: number,
    explanation: LabCopy,
    changedIndex?: number,
    output: string[] = [],
    checkpoint?: PredictionQuestion,
  ) => {
    const variables: Record<string, string> = { first };
    if (second) variables.second = second;
    const index =
      steps.push(
        makeStep({
          line,
          variables,
          stack: [{ method: 'main', values: variables, phase: 'active' }],
          heap: [{ id: '#1', type: 'int[]', values, ...(changedIndex === undefined ? {} : { changedIndex }) }],
          output,
          explanation,
        }),
      ) - 1;
    if (checkpoint) questions[index] = checkpoint;
  };

  add(
    0,
    copy(
      'Das Array {2, 5, 8} liegt im Heap als Objekt #1. first speichert nur die Referenz darauf.',
      'The array {2, 5, 8} is allocated on the heap as object #1. first stores only a reference to it.',
    ),
  );

  add(
    1,
    copy(
      'Die Zuweisung second = first steht an. Sie kopiert die Referenz, kein zweites Array.',
      'Assignment second = first is next. It copies the reference, not a second array.',
    ),
    undefined,
    [],
    question(
      copy('Was enthält second nach second = first?', 'What does second contain after second = first?'),
      [
        { label: copy('Dieselbe Referenz #1 wie first.', 'The same reference #1 as first.'), correct: true },
        { label: copy('Eine Kopie der drei Arraywerte.', 'A copy of the three array values.'), correct: false },
        { label: copy('Eine neue Referenz auf ein leeres Array.', 'A new reference to an empty array.'), correct: false },
      ],
      copy(
        'Referenzzuweisung kopiert den Verweis. Beide Variablen zeigen danach auf dasselbe Array.',
        'Reference assignment copies the reference. Both variables now point to the same array.',
      ),
    ),
  );

  second = 'ref #1';
  add(
    1,
    copy(
      'first und second zeigen beide auf #1. Im Heap existiert weiterhin nur dieses eine Array.',
      'first and second both point to #1. There is still just one array on the heap.',
    ),
    undefined,
    [],
    question(
      copy('Welchen Wert hat first[1], nachdem im nächsten Schritt second[1] = 42 ausgeführt wird?', 'What value will first[1] have after second[1] = 42 runs next?'),
      [
        { label: copy('42, weil beide auf dasselbe Heap-Array zeigen.', '42, because both point to the same heap array.'), correct: true },
        { label: copy('5, weil nur second geändert wurde.', '5, because only second was modified.'), correct: false },
        { label: copy('2, weil Index 1 verschoben wird.', '2, because index 1 shifts.'), correct: false },
      ],
      copy(
        'Da first und second dasselbe Objekt #1 referenzieren, ist die Änderung über beide Variablen sichtbar.',
        'Because first and second reference the same object #1, the mutation is visible through both variables.',
      ),
    ),
  );

  values[1] = 42;
  add(
    2,
    copy(
      'Die Änderung über second schreibt 42 in Slot 1 von Objekt #1. first sieht denselben geänderten Slot.',
      'Writing through second stores 42 in slot 1 of object #1. first observes the same changed slot.',
    ),
    1,
  );

  add(
    3,
    copy(
      'first[1] liest aus demselben Array #1 und gibt deshalb 42 aus.',
      'first[1] reads from the same array #1, so it prints 42.',
    ),
    1,
    ['42'],
  );

  return {
    id: 'references',
    title: copy('Referenzen', 'References'),
    description: copy('Zwei Variablen zeigen auf ein Array; eine Änderung ist über beide sichtbar.', 'Two variables point to one array; a change is visible through both.'),
    code,
    steps,
    questions,
  };
}

export const JAVA_LABS: JavaLabDefinition[] = [buildStreamLab(), buildRecursionLab(), buildSortLab(), buildReferencesLab()];
