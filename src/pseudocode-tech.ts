/**
 * Technology annotations in pseudocode (docs/pseudocode-language.md): `[REDIS]`, `[SQL]`, `[KAFKA]`, `[HTTP]`,
 * `[FLINK]`, `[SPARK]`, or any bracketed capitals, say which system carries out the rest of a line, and what
 * follows may use that system's own commands (`count ← [REDIS] ZCARD userRateLimitKey`).
 *
 * This module turns them into ordinary code annotations (code-annotations.ts): one over each tag, explaining the
 * technology, and one over each of its commands on the line, explaining the command. They are the same column-range
 * entries a lesson can write by hand, so the Code panel shows them on hover with no mechanism of their own, and every
 * pseudocode file in every lesson gets them. A lesson overrides or adds an explanation with a named annotation of
 * its own: `[REDIS]` for the tag, `REDIS ZCARD` or `ZCARD` for a command (file-wide, or scoped to lines).
 */
import { annotationFor } from '/code-annotations.js';
import type { CodeAnnotation } from '/code-annotations.js';

export interface Technology {
    /** As it is written in prose: "Redis". */
    name: string;
    /** What it is, and what matters about it when it appears in a design. */
    text: string;
    /** Its commands as a lesson would write them after the tag, each with what it does. */
    commands: Record<string, string>;
}

export const TECHNOLOGIES: Record<string, Technology> = {
    REDIS: {
        name: 'Redis',
        text: 'An in-memory key-value store with data structures (strings, hashes, lists, sets, sorted sets). It runs commands one at a time, so a single command is atomic; several commands are atomic only as a transaction (`MULTI` … `EXEC`) or a script (`EVAL`).',
        commands: {
            GET: 'Reads the value of a key; nothing when the key does not exist.',
            SET: 'Writes a key\'s value. With `NX` only if the key is absent; with `EX` or `PX` it also sets an expiry.',
            SETNX: 'Sets the key only if it does not exist yet: the basis of a simple lock.',
            DEL: 'Deletes keys.',
            EXISTS: 'Says whether a key exists.',
            INCR: 'Adds one to a counter and returns the new value, atomically. A key that does not exist counts as 0.',
            INCRBY: 'Adds a given amount to a counter and returns the new value, atomically.',
            DECR: 'Subtracts one from a counter and returns the new value, atomically.',
            EXPIRE: 'Gives a key a time to live in seconds: Redis deletes the key when it runs out.',
            PEXPIRE: 'Gives a key a time to live in milliseconds.',
            TTL: 'Returns how many seconds a key has left to live.',
            HGET: 'Reads one field of a hash.',
            HMGET: 'Reads several fields of a hash in one command.',
            HSET: 'Writes fields of a hash: `HSET key field value [field value …]`.',
            HINCRBY: 'Adds an amount to one field of a hash, atomically.',
            LPUSH: 'Adds items at the head of a list.',
            RPUSH: 'Adds items at the tail of a list.',
            LPOP: 'Removes and returns the item at the head of a list.',
            RPOP: 'Removes and returns the item at the tail of a list.',
            LRANGE: 'Returns a range of a list\'s items.',
            LLEN: 'Returns the length of a list.',
            SADD: 'Adds members to a set.',
            SISMEMBER: 'Says whether a value is a member of a set.',
            ZADD: 'Adds a member with a score to a sorted set (or updates its score). With a timestamp as the score, the set is a log ordered by time.',
            ZCARD: 'Returns how many members a sorted set has, in constant time.',
            ZCOUNT: 'Counts the members of a sorted set whose score lies in a range.',
            ZRANGE: 'Returns members of a sorted set by rank or by score.',
            ZREM: 'Removes members from a sorted set, by name.',
            ZREMRANGEBYSCORE: 'Removes every member of a sorted set whose score lies in a range: with timestamps as scores, everything older than a cutoff.',
            MULTI: 'Starts a transaction: the commands that follow are queued until `EXEC`.',
            EXEC: 'Runs the queued commands of a transaction, with no other client\'s command in between.',
            WATCH: 'Makes the next transaction fail if a watched key changes before `EXEC`: optimistic locking.',
            EVAL: 'Runs a Lua script on the server, start to finish, with nothing in between: several steps as one atomic step.',
            PUBLISH: 'Sends a message to every subscriber of a channel. Nothing is stored: a subscriber that is away misses it.',
            SUBSCRIBE: 'Listens for messages published to channels.',
            XADD: 'Appends an entry to a stream, a log that consumers can read and re-read.',
            XREAD: 'Reads entries from streams, optionally waiting for new ones.',
        },
    },
    SQL: {
        name: 'SQL',
        text: 'The query language of relational databases. A statement runs inside a transaction: its changes are seen by others only at `COMMIT`, and rows it reads can be locked so that no one else changes them meanwhile.',
        commands: {
            SELECT: 'Reads rows that match a condition.',
            INSERT: 'Adds new rows.',
            UPDATE: 'Changes rows that match a condition, and locks them until the transaction ends.',
            DELETE: 'Removes rows that match a condition.',
            WHERE: 'The condition that picks the rows. With no index on its columns, the database scans the whole table.',
            JOIN: 'Combines rows of two tables that match on a condition.',
            'GROUP BY': 'Collects rows into groups, one result row per group, for counts and sums.',
            'ORDER BY': 'Sorts the result.',
            LIMIT: 'Returns at most that many rows.',
            BEGIN: 'Starts a transaction.',
            COMMIT: 'Ends the transaction and makes its changes permanent and visible to others.',
            ROLLBACK: 'Ends the transaction and undoes its changes.',
            'FOR UPDATE': 'Locks the rows a `SELECT` reads until the transaction ends, so no one else can change them between the read and the write.',
            'ON CONFLICT': 'What an `INSERT` does when the row already exists: skip it or update it. Insert-or-update in one atomic statement.',
            RETURNING: 'Returns the rows a write just changed, saving a second read.',
            'CREATE INDEX': 'Builds an index, so rows are found by those columns without scanning the table.',
        },
    },
    KAFKA: {
        name: 'Kafka',
        text: 'A distributed log. Producers append messages to a topic\'s partitions; consumers read them in order and remember how far they got (their offset). Messages stay for a set time and can be read again.',
        commands: {
            PRODUCE: 'Appends a message to a topic. Messages with the same key go to the same partition, which keeps them in order.',
            CONSUME: 'Reads the next messages from a topic\'s partitions, in order.',
            POLL: 'Fetches the next batch of messages for this consumer.',
            'COMMIT OFFSET': 'Records how far this consumer has read. After a crash it resumes from the last committed offset, so messages since then are processed again.',
            COMMIT: 'Records how far this consumer has read (its offset).',
            SUBSCRIBE: 'Joins a consumer group on a topic: the group\'s members share the partitions between them.',
            SEEK: 'Moves a consumer\'s position in a partition, to replay or skip messages.',
        },
    },
    HTTP: {
        name: 'HTTP',
        text: 'The request and response protocol of the web. A request has a method, a path and headers; a response has a status code. Each request stands alone: anything that must be remembered between requests travels in the request or is kept by the server.',
        commands: {
            GET: 'Reads a resource. Safe to repeat: it changes nothing.',
            POST: 'Asks the server to do something, usually create a resource. Repeating it may do it twice unless the request carries an idempotency key.',
            PUT: 'Replaces a resource with what is sent. Repeating it leaves the same result.',
            PATCH: 'Changes part of a resource.',
            DELETE: 'Removes a resource. Repeating it leaves the same result.',
            HEAD: 'Like `GET`, but returns only the headers.',
            200: '**200 OK.** The request succeeded.',
            201: '**201 Created.** A resource was created.',
            202: '**202 Accepted.** The request was taken for processing that has not finished yet.',
            204: '**204 No Content.** It succeeded and there is nothing to return.',
            301: '**301 Moved Permanently.** The resource has a new address for good.',
            304: '**304 Not Modified.** The client\'s cached copy is still current.',
            400: '**400 Bad Request.** The request itself is malformed.',
            401: '**401 Unauthorized.** The caller has not said who they are.',
            403: '**403 Forbidden.** The caller is known and is not allowed.',
            404: '**404 Not Found.** There is no such resource.',
            409: '**409 Conflict.** The request clashes with the resource\'s current state.',
            429: '**429 Too Many Requests.** The caller has gone over its rate limit; the response often says when to retry (`Retry-After`).',
            500: '**500 Internal Server Error.** The server failed.',
            502: '**502 Bad Gateway.** A proxy got an invalid answer from the server behind it.',
            503: '**503 Service Unavailable.** The server cannot take the request now: overloaded or down for maintenance.',
            504: '**504 Gateway Timeout.** A proxy got no answer in time from the server behind it.',
            'Retry-After': 'A response header: how long the client should wait before trying again.',
            'Idempotency-Key': 'A request header carrying a unique id, so the server can recognize a retry and not do the work twice.',
            ETag: 'A response header naming this version of the resource, for caching and for conditional updates.',
            'Cache-Control': 'A header saying who may cache the response and for how long.',
            Authorization: 'A request header carrying the caller\'s credentials.',
        },
    },
    FLINK: {
        name: 'Flink',
        text: 'A stream-processing engine. It runs a pipeline over events as they arrive, keeps state per key, and takes periodic checkpoints so that after a failure it resumes with state and input position consistent.',
        commands: {
            keyBy: 'Splits the stream by a key: events with the same key go to the same worker, which keeps that key\'s state.',
            window: 'Groups a keyed stream\'s events into windows of time (tumbling, sliding or session), to compute over each.',
            process: 'Runs a function on each event, with access to the key\'s state and to timers.',
            map: 'Turns each event into one other event.',
            filter: 'Keeps only the events that pass a test.',
            reduce: 'Combines a key\'s (or a window\'s) events into one running value.',
            aggregate: 'Computes a summary of a window\'s events incrementally.',
            watermark: 'A marker in the stream saying "no events older than this are still coming", which lets windows close despite late or out-of-order events.',
            checkpoint: 'A consistent snapshot of every operator\'s state and of the input positions, taken periodically for recovery.',
            timer: 'A callback registered for a key at a future time, for timeouts and for closing windows.',
            state: 'Data the engine keeps per key between events and includes in its checkpoints.',
            sink: 'Where the pipeline writes its results.',
            source: 'Where the pipeline reads its events.',
        },
    },
    SPARK: {
        name: 'Spark',
        text: 'A batch (and micro-batch) processing engine. A job is a chain of transformations over a dataset split into partitions across machines; nothing runs until an action asks for a result.',
        commands: {
            read: 'Loads a dataset from storage, split into partitions.',
            filter: 'Keeps only the rows that pass a test. Runs within each partition: no data moves.',
            select: 'Keeps or computes columns.',
            map: 'Turns each row into another.',
            groupBy: 'Groups rows by a key. Rows with the same key must be brought to the same machine: a shuffle.',
            agg: 'Computes a summary (count, sum, average) per group.',
            reduceByKey: 'Combines the values of each key, partly before the shuffle, so less data moves.',
            join: 'Combines two datasets on a key. Unless one side is small enough to broadcast, both are shuffled.',
            repartition: 'Redistributes the rows across a given number of partitions: a full shuffle.',
            cache: 'Keeps a computed dataset in memory, so later steps do not recompute it.',
            broadcast: 'Sends a small dataset to every machine, so a join with it needs no shuffle.',
            collect: 'An action: brings every row back to the driver. Safe only for small results.',
            write: 'An action: saves the dataset to storage.',
        },
    },
};

/** A tag in the code: bracketed capitals. `[0]` and `[i]` are not tags. */
const TAG = /\[([A-Z][A-Z0-9]*)\]/g;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A line with its comment and its double-quoted strings blanked out (same length): what is left is code. */
function codeOf(line: string): string {
    let out = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i]!;
        if (ch === '"') { quoted = !quoted;out += ' ';continue; }
        if (!quoted) {
            const slashes = line.startsWith('//', i) && (i === 0 || !/[:/]/.test(line[i - 1]!));
            const hash = ch === '#' && (i === 0 || /\s/.test(line[i - 1]!)) && (i + 1 === line.length || /\s/.test(line[i + 1]!));
            if (slashes || hash) return out + ' '.repeat(line.length - i);
        }
        out += quoted ? ' ' : ch;
    }
    return out;
}

/** The annotations a tag and its commands get on one line, by the catalogue and the lesson's own entries. */
function lineAnnotations(text: string, line: number, own: readonly CodeAnnotation[]): CodeAnnotation[] {
    const code = codeOf(text), end = code.length, tags = [...code.matchAll(TAG)];
    const out: CodeAnnotation[] = [];
    const mine = (names: string[]) => annotationFor(own, names, line);
    // What a lesson's own entry says beyond its text (the concepts it explains, other code it points to) goes with it.
    const extras = (entry: CodeAnnotation | null | undefined): Partial<CodeAnnotation> =>
        ({...(entry?.concepts ? {concepts: entry.concepts} : {}), ...(entry?.see ? {see: entry.see} : {})});
    tags.forEach((tag, k) => {
        const id = tag[1]!, tech = TECHNOLOGIES[id], at = tag.index!, after = at + tag[0].length;
        const label = tech?.name ?? id;
        const tagged = mine([tag[0]]);
        out.push({...extras(tagged), line, col: at, endCol: after, text: tagged?.text ?? (tech
            ? `**${tech.name}.** ${tech.text}\n\nIn this pseudocode the tag says which system carries out the rest of the line.`
            : `**${id}.** The system that carries out the rest of this line.`)});
        // The command text runs to the next tag or the end of the code.
        const stop = tags[k + 1]?.index ?? end, region = code.slice(after, stop);
        const taken: [number, number][] = [];
        const add = (from: number, to: number, command: string, known: string | undefined) => {
            if (taken.some(([a, b]) => from < b && to > a)) return;
            taken.push([from, to]);
            const authored = mine([`${id} ${command}`, command]);
            const said = authored?.text ?? (known ? (known.startsWith('**') ? known : `\`${command}\` (${label}): ${known}`) : `\`${command}\`: a ${label} command.`);
            out.push({...extras(authored), line, col: after + from, endCol: after + to, text: said});
        };
        // Known commands, longest first, so `FOR UPDATE` is not read as `UPDATE`.
        for (const command of Object.keys(tech?.commands ?? {}).sort((a, b) => b.length - a.length)) {
            for (const m of region.matchAll(new RegExp(`(?<![\\w-])${escape(command)}(?![\\w-])`, 'g'))) add(m.index!, m.index! + command.length, command, tech!.commands[command]);
        }
        // A command in capitals that the catalogue does not know still says whose it is.
        const first = /^\s*([A-Z][A-Z0-9_]+)\b/.exec(region);
        if (first) { const from = first[0].length - first[1]!.length;add(from, from + first[1]!.length, first[1]!, undefined); }
    });
    return out;
}

/**
 * The annotations of a pseudocode file's technology tags and commands, as column-range entries. `own` are the
 * file's authored annotations: a named entry there (`[REDIS]`, `REDIS ZCARD`, `ZCARD`) replaces the catalogue's text.
 */
export function techAnnotations(source: string, own: readonly CodeAnnotation[] = []): CodeAnnotation[] {
    return source.split('\n').flatMap((text, i) => text.includes('[') ? lineAnnotations(text, i + 1, own) : []);
}
