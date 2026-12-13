/**
 * The Illustration tab's "⋯" beside ✦ Illustrate: kinds of diagram to draw of the open code file. The menu shows the
 * short label (its description as the tooltip); the diagram expert gets the fuller request, which says how to draw that
 * kind with the shapes it has (boxes, groups, graphs, tables, links), since none of these is a shape of its own.
 */
export interface IllustrationPrompt {
    label: string;
    /** One line on what the diagram shows: the menu item's tooltip. */
    description: string;
    /** The request sent to the diagram expert (hidden from the learner). */
    prompt: string;
}

export const ILLUSTRATION_PROMPTS: IllustrationPrompt[] = [
    {label: 'Sequence diagram', description: 'Who calls whom, in time order: one request end to end',
        prompt: 'A UML sequence diagram of this code, as one item of kind "sequence": follow one call or request end to end with real example values. Participants are the callers, objects, functions, services and threads that take part (an outside caller or a person as an actor), named as UML does ("lim: SlidingCounter"), left to right in the order they first take part. Each call is a sync message labelled "name(args)", answered by a return message with the value; a signal or a queued job is async; a call to itself goes from and to the same participant. Put alt / opt / loop fragments around the messages that depend on a condition or repeat, with the guard in brackets ("[estimate ≥ limit]", "[else]"). Add a note over a lifeline wherever the state or the reason matters at that moment (the values just computed, why a branch is taken). Only the messages on the path followed; the caption says what the run shows.'},
    {label: 'Activity diagram', description: 'The steps and decisions of the work, as a flow',
        prompt: 'An activity diagram of this code: the work it does as a flow, from a start node to an end node. Actions are round boxes, decisions are pill boxes with a question, and the edges from a decision are labelled with their condition (yes/no, the guard). Steps that run at the same time sit side by side in a group labelled "in parallel". Use a directed graph or boxes in a column with links; laid out top to bottom.'},
    {label: 'Collaboration diagram', description: 'The objects that work together, and the messages between them',
        prompt: 'A collaboration (communication) diagram of this code: the objects or components that work together as boxes, placed by how they relate rather than in time order, each link between two of them carrying the numbered messages sent along it ("1. get(key)", "2. put(key, v)"). Each object once; each pair of collaborators joined by one link.'},
    {label: 'Entity relationship diagram', description: 'The entities this code stores, their fields and how they relate',
        prompt: 'An entity relationship diagram of the data this code stores or works on: each entity as a table whose columns are its fields (mark the key with "key": pk, a reference with fk), and a link between related entities labelled with the relationship and its cardinality (1–1, 1–N, N–M). Include an example row where it helps. Only the entities this code really has.'},
    {label: 'Class diagram', description: 'The classes, their fields and methods, and how they relate',
        prompt: 'A class diagram of this code: each class (or record, interface) as a box with its name as the title and fields listing its attributes and then its methods, each with a short type or signature. Links between classes for inheritance ("extends", arrow to the parent), composition and aggregation ("has", with the multiplicity) and use ("uses", dashed). Only the classes and members this code defines or relies on.'},
    {label: 'State machine diagram', description: 'The states something goes through, and what moves it between them',
        prompt: 'A state machine diagram of this code: the states of the thing it manages (an object, a request, a connection, a resource) as round boxes, the start state marked, the final states marked, and a directed link for each transition labelled "event [guard] / action" with what triggers it in the code. Use a directed graph or boxes with links. Every state the code can reach; no state it cannot.'},
    {label: 'Use case diagram', description: 'Who uses this code, and what they can do with it',
        prompt: 'A use case diagram of this code: the actors who use it (people, callers, other systems) as boxes outside, the system as a framed group titled with its name, and each use case (what an actor can do with it, named by a verb) as a pill box inside. Links join each actor to the use cases they take part in; "include" and "extend" between use cases as dashed links with that label.'},
    {label: 'Component diagram', description: 'The parts of the system, and the interfaces between them',
        prompt: 'A component diagram of this code: its components (modules, classes that stand for a part, services, stores) as boxes, grouped in framed groups by layer or boundary, each showing in its fields the interface it offers. Links from a component to the ones it depends on, labelled with the interface or call used. The structure, not the order of calls.'},
    {label: 'System diagram', description: 'The whole system: clients, services, stores and the traffic between them',
        prompt: 'A system (architecture) diagram of what this code is part of: the clients, servers or services, caches, queues and databases as boxes, grouped by tier or network boundary in framed groups, with links for the requests and data that flow between them, labelled with what flows (and the protocol where it matters). Mark where this code runs. The whole picture at a glance, not the code\'s internals.'},
    {label: 'Dependency diagram', description: 'What depends on what: modules, functions or tasks',
        prompt: 'A dependency diagram of this code, as one directed graph item with a layered layout and "shape": "box": its modules, classes, functions or tasks as the vertices, each named by its identifier alone (allow, SCRIPT, redis), and an edge from each one to what it depends on, labelled with how when that is not obvious (imports, calls, reads, needs first). The entry points (what nothing else depends on) in the accent tone, external dependencies (libraries, services) in the warn tone, and any cycle\'s edges in the bad tone; say which is which in the caption, not with extra pointers or labels. Only real dependencies in this code, at most about ten vertices.'},
    {label: 'Approach decision tree', description: 'Which solution to pick, and why: the choices at a glance',
        prompt: 'An approach decision tree for the problem this code solves, as one item of kind "decision": a compact, top-down tree for choosing among the alternative solutions (brute force, sorting, hashing, two pointers, a heap, dynamic programming, … whichever really apply). Each question is short and decides between approaches by what actually separates them: the input (sorted? size? duplicates? streaming?), the constraints, the time and space required, or a trade-off (exact vs approximate, memory vs speed, simplicity). Each branch is labelled with its answer (yes / no, n ≤ 10⁴, …). Each leaf names one approach with its time and space complexity and a few words why; mark with "best" the one that fits this problem as it stands (the approach this code takes, when it is the right one). At most four levels and about six leaves: only the questions that change the answer.'},
    {label: 'Flow diagram', description: 'The control flow: the branches and loops, step by step',
        prompt: 'A flow diagram (flowchart) of this code: its control flow from start to end. Each step is a box with what it does, each decision a pill box with its condition and labelled yes/no edges, each loop an edge back to where it starts. Use a directed graph or boxes in a column with links, top to bottom, with the code\'s own names.'},
];

/** The topic sent to the diagram expert for a preset: its request, focused by what the learner asked (if anything). */
export function illustrationPresetTopic(preset: IllustrationPrompt, path: string, ask: string): string {
    return `${preset.prompt}${ask ? ` Focus on: ${ask}.` : ''} It is of ${path}: use its own names, data and steps.`;
}
