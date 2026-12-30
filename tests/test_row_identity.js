const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const s={require,__dirname,process,console};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'test_voiceguard_ui_edges.js'),'utf8').split('const cases = [')[0]+'\nglobalThis.fixture=fresh;',s);
let failed=0;for(const [name,fn] of Object.entries({
contradiction(f){f.setInbound({[f.aliceId]:[{audioLevel:.8,userId:f.bobId}]});f.plugin.start();f.step();assert.equal(f.plugin.signals.get(f.aliceId).mapped,false)},
conflict(f){f.setInbound({[f.aliceId]:[{audioLevel:.8,userId:f.aliceId,participantUserId:f.bobId}]});f.plugin.start();f.step();assert.equal(f.plugin.signals.get(f.aliceId).mapped,false)},
equal(f){f.setInbound({[f.aliceId]:[{audioLevel:.8}],[f.bobId]:[{audioLevel:.8}]});f.plugin.start();f.step();assert.equal(f.plugin.signals.get(f.aliceId).mapped,true);assert.equal(f.plugin.signals.get(f.bobId).mapped,true)},
alias(f){const row={audioLevel:.8};f.setInbound({[f.aliceId]:[row],[f.bobId]:[row]});f.plugin.start();f.step();assert.equal(f.plugin.signals.get(f.aliceId).mapped,false);assert.equal(f.plugin.signals.get(f.bobId).mapped,false)}
})){const f=s.fixture();try{fn(f);assert.equal(f.networkCalls(),0);console.log(name+' PASS')}catch(e){failed++;console.log(name+' FAIL '+e.message)}finally{f.plugin.stop()}}process.exitCode=failed?1:0;
