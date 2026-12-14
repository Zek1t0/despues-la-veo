// Loaded only by the Chrome benchmark. Times use the same epoch in both
// realms and exclude the fixture setup unless a measured operation is active.
exports.mainTrace = `(()=>{
  const NativeWorker=window.Worker;
  window.Worker=class extends NativeWorker {
    constructor(url,...options){
      super(url,...options);
      if(!String(url).includes("expo-sqlite"))return;
      const pending=new Map();
      const send=this.postMessage.bind(this);
      this.postMessage=(message,...args)=>{
        const samples=window.granularWorkerSamples;
        if(samples&&Number.isInteger(message.id)){
          pending.set(message.id,{samples,type:message.type,sent:performance.timeOrigin+performance.now()});
        }
        return send(message,...args);
      };
      this.addEventListener("message",event=>{
        const timing=event.data?.granularTiming;
        const request=pending.get(event.data?.id);
        if(!request)return;
        pending.delete(event.data.id);
        if(!timing)return;
        const arrived=performance.timeOrigin+performance.now();
        request.samples.push({type:request.type,sent:request.sent,
          inboundMs:timing.start-request.sent,workerMs:timing.finish-timing.start,
          outboundMs:arrived-timing.finish});
      });
    }
  };
})()`;

exports.workerTrace = `(()=>{
  const starts=new Map();
  self.addEventListener("message",event=>{
    if(Number.isInteger(event.data?.id)&&!event.data.isSync)
      starts.set(event.data.id,performance.timeOrigin+performance.now());
  });
  const send=self.postMessage.bind(self);
  self.postMessage=(message,...args)=>{
    const start=starts.get(message?.id);
    if(start!==undefined){
      starts.delete(message.id);
      message.granularTiming={start,finish:performance.timeOrigin+performance.now()};
    }
    return send(message,...args);
  };
})();\n`;
