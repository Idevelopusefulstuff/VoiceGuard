const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const s={require,__dirname,process,console};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'test_voiceguard_ui_edges.js'),'utf8').split('const cases = [')[0]+'\nglobalThis.fixture=fresh;',s);
let failed=0;for(const [name,fn] of Object.entries({
frozen(f){f.setInbound({[f.aliceId]:[{audioLevel:.9,packetsReceived:10,totalSamplesDuration:1,totalAudioEnergy:.8}]});f.plugin.start();f.step(60);assert.equal(f.plugin.signals.get(f.aliceId).mapped,false);assert.equal(f.plugin.ownedMutes.has(f.aliceId),false)},
dtx(f){f.setInbound({[f.aliceId]:[{audioLevel:0,packetsReceived:0,totalSamplesDuration:0,totalAudioEnergy:0}]});f.plugin.start();f.step(4);assert.equal(f.plugin.signals.get(f.aliceId).mapped,false)},
zero(f){const x={audioLevel:0,packetsReceived:10,totalSamplesDuration:1,totalAudioEnergy:0};f.setInbound({[f.aliceId]:[x]});f.plugin.start();f.step();x.packetsReceived++;x.totalSamplesDuration+=.08;f.step();assert.equal(f.plugin.signals.get(f.aliceId).mapped,true);assert.equal(f.plugin.signals.get(f.aliceId).raw,0)},
legacy(f){f.setInbound({[f.aliceId]:[{audioLevel:.2}]});f.plugin.start();f.step();assert.equal(f.plugin.signals.get(f.aliceId).mapped,true)}
})){const f=s.fixture();try{fn(f);assert.equal(f.networkCalls(),0);console.log(name+' PASS')}catch(e){failed++;console.log(name+' FAIL '+e.message)}finally{f.plugin.stop()}}process.exitCode=failed?1:0;
