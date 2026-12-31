"use strict";
// Isolated synthetic test: no Discord client, no DOM, audio, network, files from
// the live installation, account data, persistence, or calls to plugin.start().
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const fixture = `
"use strict";
const Plugin = module.exports;
const A = "synthetic-A", B = "synthetic-B";
const out = [];
const check = (condition, message) => { if (!condition) throw Error(message); };
const test = (name, expectedBaseline, fn) => {
    try { fn(); out.push({name, expectedBaseline, pass:true}); }
    catch (e) { out.push({name, expectedBaseline, pass:false, detail:e.message}); }
};
const wrap = {
    map: rows => new Map(rows.map((r,i) => ["stream"+i,r])),
    set: rows => new Set(rows),
    object: rows => Object.fromEntries(rows.map((r,i) => ["stream"+i,r]))
};
function harness(inbound) {
    const plugin = Object.create(Plugin.prototype);
    const connection = { connectionState:"CONNECTED", stats:{rtp:{inbound}} };
    plugin.store = name => name === "MediaEngineStore"
      ? { getMediaEngine:() => ({connections:[connection]}) } : null;
    return {
        sample: () => plugin.readRtpSignals([A,B]).values,
        replace: value => { connection.stats.rtp.inbound = value; }
    };
}
function counter(extra = {}) {
    return {audioLevel:.8, packetsReceived:10, totalSamplesDuration:1,
      totalAudioEnergy:.2, ...extra};
}
function advance(row) {
    row.packetsReceived += 1;
    row.totalSamplesDuration += .1;
    row.totalAudioEnergy += .1;
}
for (const [kind,w] of Object.entries(wrap)) {
    test(kind + " contradictory inner ID", false, () => {
        const f = harness({[A]:w([{audioLevel:.8,userId:B}])});
        check(!f.sample().has(A), "contradictory row mapped");
    });
    test(kind + " conflicting explicit IDs", false, () => {
        const f = harness({[A]:w([{audioLevel:.8,userId:A,participantUserId:B}])});
        check(!f.sample().has(A), "conflicting inner IDs mapped");
    });
    test(kind + " aliased inner row in distinct wrappers", false, () => {
        const row={audioLevel:.8};
        const f=harness({[A]:w([row]),[B]:w([row])});
        check(f.sample().size===0, "aliased row mapped");
    });
    test(kind + " aliased inner row across wrapper types", false, () => {
        const row={audioLevel:.8};
        const f=harness({[A]:w([row]),[B]:[row]});
        check(f.sample().size===0, "cross-type row alias mapped");
    });
    test(kind + " independent equal legacy levels", true, () => {
        const f=harness({[A]:w([{audioLevel:.8}]),[B]:w([{audioLevel:.8}])});
        const got=f.sample();
        check(got.size===2&&got.get(A).level===.8&&got.get(B).level===.8,
          "separate equal rows were lost");
    });
    test(kind + " explicit matching legacy identity", true, () => {
        const f=harness({[A]:w([{audioLevel:.6,userId:A,participantUserId:A}])});
        check(f.sample().get(A)?.level===.6, "matching legacy row was lost");
    });
    test(kind + " first counter sample unconfirmed", false, () => {
        const f=harness({[A]:w([counter()])});
        check(!f.sample().has(A), "first counter sample mapped");
    });
    test(kind + " advancing counter sample valid", true, () => {
        const row=counter(); const f=harness({[A]:w([row])});
        f.sample(); advance(row);
        check(f.sample().get(A)?.level===.8, "advancing valid row was lost");
    });
    test(kind + " frozen counter after positive sample", false, () => {
        const row=counter(); const f=harness({[A]:w([row])});
        f.sample(); advance(row); f.sample();
        check(!f.sample().has(A), "frozen row mapped");
    });
    test(kind + " packet regression", false, () => {
        const row=counter(); const f=harness({[A]:w([row])});
        f.sample(); advance(row); f.sample(); row.packetsReceived--;
        row.totalSamplesDuration+=.1; row.totalAudioEnergy+=.1;
        check(!f.sample().has(A), "regressing packets mapped");
    });
    test(kind + " duration regression", false, () => {
        const row=counter(); const f=harness({[A]:w([row])});
        f.sample(); advance(row); f.sample(); row.packetsReceived++;
        row.totalSamplesDuration-=.1; row.totalAudioEnergy+=.1;
        check(!f.sample().has(A), "regressing duration mapped");
    });
    test(kind + " energy regression", false, () => {
        const row=counter(); const f=harness({[A]:w([row])});
        f.sample(); advance(row); f.sample(); row.packetsReceived++;
        row.totalSamplesDuration+=.1; row.totalAudioEnergy-=.1;
        check(!f.sample().has(A), "regressing energy mapped");
    });
    test(kind + " malformed partial counters", false, () => {
        const f=harness({[A]:w([{audioLevel:.8,packetsReceived:1}])});
        check(!f.sample().has(A), "partial counters mapped");
    });
    test(kind + " malformed nonnumeric counters", false, () => {
        const f=harness({[A]:w([counter({packetsReceived:"10"})])});
        check(!f.sample().has(A), "nonnumeric counters mapped");
    });
    test(kind + " multiple counter-bearing rows abstain", false, () => {
        const f=harness({[A]:w([counter(),counter({packetsReceived:20})])});
        check(!f.sample().has(A), "ambiguous multiple counter rows mapped");
    });
    test(kind + " advancing quiet zero valid", true, () => {
        const row=counter({audioLevel:0});const f=harness({[A]:w([row])});
        f.sample(); advance(row);
        check(f.sample().get(A)?.level===0,"fresh mapped zero was lost");
    });
}
test("direct contradictory identity still rejected", true, () => {
    check(!harness({[A]:{audioLevel:.8,userId:B}}).sample().has(A),
      "direct contrary ID mapped");
});
test("array contradictory identity still rejected", true, () => {
    check(!harness({[A]:[[{audioLevel:.8,userId:B}]]}).sample().has(A),
      "nested array contrary ID mapped");
});
test("direct equal independent legacy signals preserved", true, () => {
    check(harness({[A]:{audioLevel:.4},[B]:{audioLevel:.4}}).sample().size===2,
      "independent equal direct rows lost");
});
test("array equal independent legacy signals preserved", true, () => {
    check(harness({[A]:[{audioLevel:.4}],[B]:[{audioLevel:.4}]}).sample().size===2,
      "independent equal array rows lost");
});
test("array single row advancing/frozen counter semantics unchanged", true, () => {
    const row=counter();const f=harness({[A]:[row]});
    check(!f.sample().has(A),"first array sample mapped");
    advance(row);check(f.sample().get(A)?.level===.8,"valid advance lost");
    check(!f.sample().has(A),"frozen array sample mapped");
});
test("non-array wrapper explicit contradiction still rejected", true, () => {
    const entry=new Map([["stream",{audioLevel:.8}]]);entry.userId=B;
    check(!harness({[A]:entry}).sample().has(A),"wrapper contrary ID mapped");
});
test("same non-array wrapper alias still rejected", true, () => {
    const entry=new Set([{audioLevel:.8}]);
    check(harness({[A]:entry,[B]:entry}).sample().size===0,"aliased wrapper mapped");
});
test("outer counters cannot attest unrelated inner row", false, () => {
    const entry={stream:{audioLevel:.8},packetsReceived:10,totalSamplesDuration:1,totalAudioEnergy:.2};
    const f=harness({[A]:entry});f.sample();advance(entry);
    check(!f.sample().has(A),"unrelated wrapper counters attested inner audio");
});
test("matching identity metadata on wrapper without counters preserved", true, () => {
    const entry={userId:A,stream:{audioLevel:.8,userId:A}};
    check(harness({[A]:entry}).sample().get(A)?.level===.8,"matching wrapper lost");
});
test("unsupported map nesting not broadened by normalization", true, () => {
    const entry=new Map([["stream",[{audioLevel:.8}]]]);
    check(!harness({[A]:entry}).sample().has(A),"unsupported nested shape mapped");
});
test("unknown and absent entries remain unmapped", true, () => {
    check(harness({[A]:{},[B]:null}).sample().size===0,"unknown entry mapped");
});
out;
`;

const results = {};
const inputs = [["candidate","VoiceGuard.plugin.js"]];
// Optional local review mode; the public regression needs no baseline file.
if (process.argv.length === 3 && process.argv[2] === "--baseline") {
    inputs.unshift(["baseline","VoiceGuard.baseline.js"]);
} else if (process.argv.length !== 2) {
    throw Error("Usage: node tests/test_rtp_wrapper_rows.js [--baseline]");
}
for (const [kind, name] of inputs) {
    const text = fs.readFileSync(path.join(__dirname,"..",name),"utf8");
    const actual = vm.runInNewContext(text + "\n" + fixture, {module:{exports:{}}},
       {filename:name,timeout:1000});
    const mismatch = actual.filter(x => x.pass !== (kind==="baseline" ? x.expectedBaseline : true));
    results[kind]={total:actual.length,passed:actual.filter(x=>x.pass).length,
       failed:actual.filter(x=>!x.pass).length,mismatch:mismatch.length};
    for (const item of actual) console.log(kind+" "+(item.pass?"PASS":"FAIL")+" "+item.name+
      (item.detail?" — "+item.detail:""));
    if (mismatch.length) { console.error(kind+" expectation mismatch",JSON.stringify(mismatch));process.exitCode=1; }
}
console.log("SUMMARY "+JSON.stringify(results));
