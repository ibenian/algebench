// Interview questions (the Real question pattern): when one is under way, and the record of what was said about it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INTERVIEW_OPENING, addExchange, appendCell, cellLine, hasSpoken, interviewText, isInterview, newNotebook, notebookChatContext, openInterview,
    type Cell, type Evaluation, type Question } from '/notebook/model.js';

const question = (over: Partial<Question> = {}): Question => ({kind: 'free', prompt: 'How much water is trapped?', options: [], reasoning: 'required', concepts: [],
    pattern: 'pattern_recognition.real_question', key: {correct: [], answer: 'SECRET two pointers', criteria: 'SECRET criteria'}, ...over});
const withQuestion = (q: Question) => appendCell(newNotebook('n'), {type: 'question', question: q});
type QuestionCell = Cell & {type: 'question'};

test('an interview is a Real question asked in words; another kind or pattern is not', () => {
    assert.ok(isInterview(question()));
    assert.ok(!isInterview(question({kind: 'single'})));
    assert.ok(!isInterview(question({pattern: 'pattern_recognition.hidden_pattern'})));
    assert.ok(!isInterview(question({pattern: undefined})));
});

test('the chat is the interviewer while the question is the working cell and not assessed, and never gets the key', () => {
    const {notebook, cell} = withQuestion(question());
    assert.equal(openInterview(notebook)?.id, cell.id);
    const ctx = notebookChatContext(notebook);
    assert.equal(ctx.working?.interview, true);
    assert.doesNotMatch(JSON.stringify(ctx), /SECRET/);
    const evaluation = {id: 'e', score: 1, verdict: 'correct', feedback: 'f', concepts: [], at: 1} as Evaluation;
    const done = {...notebook, cells: [{...cell, evaluation} as Cell]};
    assert.equal(openInterview(done), null);
    assert.equal(notebookChatContext(done).working?.interview, undefined);
    assert.equal(openInterview({...notebook, workingCellId: null}), null);
    assert.equal(openInterview(null), null);
});

test('the record keeps each exchange in order; opening it is not something the student said', () => {
    let c = withQuestion(question()).cell as QuestionCell;
    c = addExchange(c, INTERVIEW_OPENING, 'Take your time. Where would you start?');
    assert.ok(!hasSpoken(c));
    c = addExchange(c, 'Each bar holds water up to the lower of the two walls.', '');
    c = addExchange(c, 'So I need the highest on each side.', 'How would you get those?');
    assert.ok(hasSpoken(c));
    assert.equal(interviewText(c), ['Interviewer: Take your time. Where would you start?', 'Student: Each bar holds water up to the lower of the two walls.',
        'Student: So I need the highest on each side.', 'Interviewer: How would you get those?'].join('\n'));
    for (let i = 0; i < 200; i++) c = addExchange(c, 'x'.repeat(3000), 'y'.repeat(3000));
    assert.ok(interviewText(c).length <= 14_000);
});

test('the history tells a solution found alone from one reached with guidance', () => {
    const cell = withQuestion(question()).cell as QuestionCell;
    const line = (discovery: 'independent' | 'guided') => cellLine({...cell, evaluation: {id: 'e', score: .8, verdict: 'correct', feedback: 'f', concepts: [], at: 1,
        interview: {discovery, assistance: 'light', skills: []}}});
    assert.match(line('independent'), /solution found independently, help given: light/);
    assert.match(line('guided'), /solution reached with guidance/);
});
