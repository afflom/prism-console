// Local agent custody. The private revision executes the transitions. SQLite
// provides a shared compare-and-swap head and an atomic delivery destination.
import {createCipheriv,createDecipheriv,createHash,hkdfSync,randomBytes} from 'node:crypto';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function privateRun({db,reference,flowId,draftKey,invoke}){
  const id=hash(['prism.private-flow.v1',reference,flowId]);
  const bytes=Buffer.from(draftKey,'base64url');
  if(bytes.length!==32||bytes.toString('base64url')!==draftKey)throw Error('INVALID_DRAFT_KEY');
  const key=hkdfSync('sha256',bytes,Buffer.from(id),'prism.flow.checkpoint.v1',32);
  db.exec(`CREATE TABLE IF NOT EXISTS flow_heads(id TEXT PRIMARY KEY, head TEXT NOT NULL, body BLOB NOT NULL);
           CREATE TABLE IF NOT EXISTS flow_deliveries(id TEXT PRIMARY KEY, body BLOB NOT NULL)`);
  const current=()=>db.prepare('SELECT head,body FROM flow_heads WHERE id=?').get(id);
  function seal(data,label){
    const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
    cipher.setAAD(Buffer.from(label));
    return Buffer.concat([iv,cipher.update(JSON.stringify(data)),cipher.final(),cipher.getAuthTag()]);
  }
  function open(body,label){
    try{
      const cipher=createDecipheriv('aes-256-gcm',key,body.slice(0,12));
      cipher.setAAD(Buffer.from(label));
      cipher.setAuthTag(body.slice(-16));
      return JSON.parse(Buffer.concat([cipher.update(body.slice(12,-16)),cipher.final()]));
    }catch{throw Error('INVALID_SEAL')}
  }
  async function execute(fields){
    const result=await invoke({action:'build_revision',reference,view:'flow',flow:{...fields,flowId}});
    if(result.reference!==reference||result.flow?.flowId!==flowId||result.flow.revisionSource!==result.sourceBlake3||
       !result.flow.checkpointKappa||result.flow.refused)throw Error('INVALID_TRANSITION');
    return result.flow;
  }
  function commit(flow,expected){
    const head=hash([id,expected,flow.checkpointKappa]);
    const body=seal(flow,id+head);
    const write=expected===null?
      db.prepare('INSERT OR IGNORE INTO flow_heads VALUES(?,?,?)').run(id,head,body):
      db.prepare('UPDATE flow_heads SET head=?,body=? WHERE id=? AND head=?').run(head,body,id,expected);
    if(write.changes!==1)throw Error('OBSOLETE_HEAD');
    return {head,flow};
  }
  async function resume(expected){
    const row=current();
    if(!row||expected!==undefined&&expected!==row.head)throw Error('OBSOLETE_HEAD');
    const state=open(row.body,id+row.head);
    const flow=await execute({action:'get',flowState:state});
    if(flow.checkpointKappa!==state.checkpointKappa)throw Error('INVALID_CHECKPOINT');
    return {head:row.head,flow};
  }
  return {
    async create(steps){return commit(await execute({action:'create',steps}),null)},
    resume,
    async advance(head,event){
      const {flow}=await resume(head);
      const next=await execute({action:'advance',flowState:flow,event});
      return commit(next,head);
    },
    // Delivery is the encrypted inbox insert itself. Never run an arbitrary
    // external callback under a local transaction and promise exactly-once.
    async deliver(head,stepId,payload){
      const {flow}=await resume(head);
      const step=flow.steps.find(s=>s.id===stepId);
      if(!step?.idempotencyKey||step.state!=='Dispatched')throw Error('STEP_NOT_DISPATCHED');
      const receipt=hash([id,step.idempotencyKey]);
      db.exec('BEGIN IMMEDIATE');
      try{
        if(current()?.head!==head)throw Error('OBSOLETE_HEAD');
        const stored=db.prepare('SELECT body FROM flow_deliveries WHERE id=?').get(receipt);
        if(stored){
          if(hash(open(stored.body,receipt))!==hash(payload))throw Error('DELIVERY_CONFLICT');
        }else db.prepare('INSERT INTO flow_deliveries VALUES(?,?)').run(receipt,seal(payload,receipt));
        db.exec('COMMIT');
        return {receipt,inserted:!stored};
      }catch(error){db.exec('ROLLBACK');throw error}
    }
  };
}
