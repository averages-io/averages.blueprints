// Made-up classes in the shape the API answers with (averages.api src/blueprints.ts), for `npm run dev` and the tests.
// Nobody real: Sam Rivera's grades. The days move along with today, so nothing in here gets old.
const A = (t, s, p, d) => ({ t, s, p, d });
const CLASSES = [
  {
    id: 'alg',
    n: 'Algebra 2',
    per: 1,
    e: '🧮',
    c: '#2f5fb3',
    cats: [
      {
        n: 'Tests',
        w: 50,
        a: [A('Unit 4 Quiz: Polynomials', 39, 50, 'Dec 16'), A('Unit 3 Test: Quadratics', 41, 50, 'Dec 4'), A('Unit 2 Test: Functions', 46, 50, 'Nov 13')],
        more: [A('Quiz: Factoring', 43, 50, 'Nov 24'), A('Quiz: Systems', 29, 50, 'Nov 5'), A('Unit 1 Test: Equations', 45, 50, 'Oct 29'), A('Quiz: Graphing', 47, 50, 'Oct 22')],
      },
      {
        n: 'Homework',
        w: 30,
        a: [A('HW 6.2: Logs', null, 20, 'Jan 5'), A('HW 6.1: Exponential Growth', 10, 10, 'Dec 18'), A('HW 5.4: Long Division', 17, 20, 'Dec 14'), A('HW 5.3: Factoring', 20, 20, 'Dec 10')],
        more: [
          A('HW 5.2: Multiplying', 10, 10, 'Dec 8'),
          A('HW 5.1: Adding and Subtracting', 9, 10, 'Dec 7'),
          A('HW 4.6: The Discriminant', 10, 10, 'Dec 2'),
          A('HW 4.5: Quadratic Formula', 8, 10, 'Dec 1'),
          A('HW 4.4: Completing the Square', 7, 10, 'Nov 30'),
          A('HW 4.3: Complex Numbers', 10, 10, 'Nov 23'),
          A('HW 4.2: Vertex Form', 9, 10, 'Nov 20'),
          A('HW 4.1: Parabolas', 10, 10, 'Nov 18'),
          A('HW 3.5: Word Problems', 0, 10, 'Nov 17'),
          A('HW 3.4: Matrices', 10, 10, 'Nov 12'),
          A('HW 3.3: Elimination', 9, 10, 'Nov 10'),
          A('HW 3.2: Substitution', 10, 10, 'Nov 9'),
          A('HW 3.1: Graphing Systems', 10, 10, 'Nov 4'),
          A('HW 2.6: Piecewise', 8, 10, 'Nov 3'),
          A('HW 2.5: Absolute Value', 10, 10, 'Nov 2'),
          A('HW 2.4: Inverses', 9, 10, 'Oct 30'),
          A('HW 2.3: Transformations', 10, 10, 'Oct 28'),
          A('HW 2.2: Domain and Range', 10, 10, 'Oct 27'),
          A('HW 2.1: Functions', 10, 10, 'Oct 26'),
          A('HW 1.4: Inequalities', 9, 10, 'Oct 23'),
          A('HW 1.3: Solving Equations', 10, 10, 'Oct 21'),
          A('HW 1.2: Exponents', 10, 10, 'Oct 20'),
          A('HW 1.1: Order of Operations', 10, 10, 'Oct 19'),
        ],
      },
      {
        n: 'Participation',
        w: 20,
        a: [A('Week 14', 10, 10, 'Dec 18'), A('Week 13', 9, 10, 'Dec 11')],
        more: [
          A('Week 12', 10, 10, 'Dec 4'),
          A('Week 11', 10, 10, 'Nov 25'),
          A('Week 10', 8, 10, 'Nov 20'),
          A('Week 9', 10, 10, 'Nov 13'),
          A('Week 8', 10, 10, 'Nov 6'),
          A('Week 7', 10, 10, 'Oct 30'),
          A('Week 6', 9, 10, 'Oct 23'),
        ],
      },
    ],
  },
  {
    id: 'bio',
    n: 'Biology',
    per: 2,
    e: '🧪',
    c: '#387f33',
    cats: [
      {
        n: 'Tests',
        w: 60,
        a: [A('Cells Test', 42, 50, 'Dec 11'), A('Ecology Quiz', 21, 25, 'Nov 19')],
        more: [A('Enzymes Quiz', 23, 25, 'Dec 2'), A('Biomolecules Test', 41, 50, 'Nov 6'), A('Lab Safety Quiz', 24, 25, 'Oct 22')],
      },
      {
        n: 'Labs',
        w: 40,
        a: [A('Lab: Enzymes', null, 20, 'Jan 8'), A('Lab: Cell Division', 18, 20, 'Dec 17'), A('Lab: Osmosis', 17, 20, 'Dec 9')],
        more: [
          A('Lab: Diffusion', 19, 20, 'Dec 1'),
          A('Lab: Microscopes', 16, 20, 'Nov 23'),
          A('Lab: Food Webs', 20, 20, 'Nov 17'),
          A('Lab: Photosynthesis', 18, 20, 'Nov 10'),
          A('Lab: Yeast', 15, 20, 'Nov 3'),
          A('Lab: pH', 19, 20, 'Oct 28'),
          A('Lab: Soil', 17, 20, 'Oct 20'),
        ],
      },
    ],
  },
  {
    id: 'eng',
    n: 'English 10',
    per: 3,
    e: '📖',
    c: '#a63a4f',
    cats: [
      {
        n: 'Essays',
        w: 55,
        a: [A('Poetry Response', 47, 50, 'Dec 15'), A('Argument Essay', 92, 100, 'Dec 1')],
        more: [A('Short Story', 45, 50, 'Nov 12'), A('Summer Reading Essay', 95, 100, 'Oct 23')],
      },
      {
        n: 'Reading',
        w: 45,
        a: [A('Reading Log 9', 10, 10, 'Dec 16'), A('Reading Log 8', 9, 10, 'Dec 9')],
        more: [
          A('Reading Log 7', 10, 10, 'Dec 2'),
          A('Reading Log 6', 10, 10, 'Nov 24'),
          A('Reading Log 5', 8, 10, 'Nov 18'),
          A('Reading Log 4', 10, 10, 'Nov 11'),
          A('Reading Log 3', 9, 10, 'Nov 4'),
          A('Reading Log 2', 10, 10, 'Oct 28'),
          A('Reading Log 1', 10, 10, 'Oct 21'),
        ],
      },
    ],
  },
  {
    id: 'geo',
    n: 'AP Human Geography',
    per: 4,
    e: '🗺️',
    c: '#4c7a5a',
    cats: [
      {
        n: 'Exams',
        w: 70,
        a: [A('Unit 4 Exam: Culture', 58, 75, 'Dec 10'), A('Unit 3 Exam: Migration', 61, 75, 'Nov 19')],
        more: [A('Unit 2 Exam: Population', 63, 75, 'Oct 29')],
      },
      {
        n: 'Classwork',
        w: 30,
        a: [A('Unit 5 Notes', null, 15, 'Jan 6'), A('Map Project', 44, 50, 'Dec 3')],
        more: [
          A('Unit 4 Notes', 15, 15, 'Dec 8'),
          A('Religion Map', 12, 15, 'Dec 1'),
          A('Language Tree', 14, 15, 'Nov 24'),
          A('Practice FRQ 4', 9, 15, 'Nov 20'),
          A('Unit 3 Notes', 15, 15, 'Nov 17'),
          A('Push and Pull', 13, 15, 'Nov 12'),
          A('Refugee Article', 14, 15, 'Nov 9'),
          A('Practice FRQ 3', 10, 15, 'Nov 5'),
          A('Migration Map', 15, 15, 'Nov 3'),
          A('Unit 2 Notes', 15, 15, 'Oct 28'),
          A('Population Pyramids', 13, 15, 'Oct 26'),
          A('Practice FRQ 2', 8, 15, 'Oct 23'),
          A('Density Lab', 14, 15, 'Oct 21'),
        ],
      },
    ],
  },
  {
    id: 'spa',
    n: 'Spanish 2A',
    per: 5,
    e: '🗣️',
    c: '#7a4fae',
    cats: [
      { n: 'Exámenes', w: 40, a: [A('Examen: Unidad 4', 45, 50, 'Dec 9')], more: [A('Examen: Unidad 3', 43, 50, 'Nov 18'), A('Examen: Unidad 2', 47, 50, 'Oct 28')] },
      {
        n: 'Práctica',
        w: 40,
        a: [A('Vocab Quiz 7', 19, 20, 'Dec 16'), A('Vocab Quiz 6', 18, 20, 'Dec 2')],
        more: [
          A('Práctica 8', 20, 20, 'Dec 11'),
          A('Práctica 7', 18, 20, 'Dec 4'),
          A('Vocab Quiz 5', 17, 20, 'Nov 24'),
          A('Práctica 6', 20, 20, 'Nov 20'),
          A('Vocab Quiz 4', 19, 20, 'Nov 12'),
          A('Práctica 5', 16, 20, 'Nov 6'),
          A('Vocab Quiz 3', 20, 20, 'Nov 4'),
          A('Práctica 4', 19, 20, 'Oct 30'),
          A('Vocab Quiz 2', 18, 20, 'Oct 22'),
        ],
      },
      { n: 'Speaking', w: 20, a: [A('Mi Ciudad', 35, 40, 'Dec 14')], more: [A('La Comida', 37, 40, 'Nov 16'), A('Mi Familia', 36, 40, 'Oct 26')] },
    ],
  },
];

/** Three more, for the draft's 8 courses button. */
const EXTRA = [
  {
    id: 'cs',
    n: 'Computer Science',
    per: 6,
    e: '💻',
    c: '#2d6f8f',
    cats: [
      {
        n: 'Projects',
        w: 60,
        a: [A('Quiz Game', null, 50, 'Jan 7'), A('Tip Calculator', 48, 50, 'Dec 11'), A('Mad Libs', 44, 50, 'Nov 20')],
        more: [A('Maze Solver', 46, 50, 'Dec 2'), A('Drawing Robot', 50, 50, 'Nov 6'), A('Hello World', 25, 25, 'Oct 23')],
      },
      {
        n: 'Practice',
        w: 40,
        a: [A('Loops', 14, 15, 'Dec 16'), A('Lists', 12, 15, 'Dec 9')],
        more: [
          A('While Loops', 15, 15, 'Dec 4'),
          A('Functions', 11, 15, 'Nov 24'),
          A('Return Values', 13, 15, 'Nov 18'),
          A('If and Else', 15, 15, 'Nov 12'),
          A('Booleans', 14, 15, 'Nov 5'),
          A('Strings', 15, 15, 'Oct 29'),
          A('Variables', 15, 15, 'Oct 21'),
        ],
      },
    ],
  },
  {
    id: 'pe',
    n: 'Health and PE',
    per: 7,
    e: '🏃',
    c: '#c2562b',
    cats: [
      {
        n: 'Participation',
        w: 70,
        a: [A('Week 14', 10, 10, 'Dec 18'), A('Week 13', 10, 10, 'Dec 11'), A('Week 12', 9, 10, 'Dec 4')],
        more: [
          A('Week 11', 10, 10, 'Nov 25'),
          A('Week 10', 10, 10, 'Nov 20'),
          A('Week 9', 10, 10, 'Nov 13'),
          A('Week 8', 7, 10, 'Nov 6'),
          A('Week 7', 10, 10, 'Oct 30'),
          A('Week 6', 10, 10, 'Oct 23'),
        ],
      },
      {
        n: 'Health',
        w: 30,
        a: [A('Nutrition Quiz', 18, 20, 'Dec 8')],
        more: [A('First Aid Quiz', 19, 20, 'Nov 17'), A('Sleep Log', 20, 20, 'Oct 27')],
      },
    ],
  },
  {
    id: 'art',
    n: 'Art 1',
    per: 8,
    e: '🎨',
    c: '#b03f7a',
    cats: [
      {
        n: 'Pieces',
        w: 75,
        a: [A('Self Portrait', null, 100, 'Jan 8'), A('Still Life', 78, 100, 'Dec 14'), A('Perspective Drawing', 71, 100, 'Nov 23')],
        more: [A('Color Wheel', 45, 50, 'Nov 9'), A('Blind Contour', 41, 50, 'Oct 26')],
      },
      {
        n: 'Sketchbook',
        w: 25,
        a: [A('Sketchbook 7', 9, 10, 'Dec 17'), A('Sketchbook 6', 7, 10, 'Dec 10')],
        more: [A('Sketchbook 5', 8, 10, 'Dec 3'), A('Sketchbook 4', 10, 10, 'Nov 19'), A('Sketchbook 3', 9, 10, 'Nov 12'), A('Sketchbook 2', 10, 10, 'Nov 5'), A('Sketchbook 1', 6, 10, 'Oct 22')],
      },
    ],
  },
];

const WRITTEN = Date.UTC(2026, 11, 19, 20); // the day these were written for
/** many: eight classes instead of five. full: as many scores as a class has at the end of a term. */
export function sample({ many = false, full = false, now = Date.now() } = {}) {
  let id = 7000;
  const at = d => Date.parse(`${d}, ${d.startsWith('Jan') ? 2027 : 2026} 20:00:00Z`) - WRITTEN + now;
  return {
    student: 'sample-student-sample-1',
    since: 1,
    at: now,
    term: 'Quarter 2',
    partial: false,
    classes: [...CLASSES, ...(many ? EXTRA : [])].map((c, n) => ({
      id: String(9000 + n),
      n: c.n,
      per: String(c.per),
      pct: null,
      cats: c.cats.map(k => ({
        n: k.n,
        w: k.w,
        // ids first, for all of them, so a score keeps its own with and without `full`
        a: [...k.a, ...k.more.map(a => ({ ...a, old: true }))]
          .map(a => ({ id: String(++id), t: a.t, s: a.s, p: a.p, at: at(a.d), old: a.old }))
          .filter(a => full || !a.old)
          .map(({ old, ...a }) => a)
          .reverse(),
      })),
    })),
  };
}
