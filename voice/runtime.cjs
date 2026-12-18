// Local changes to vosk-browser 0.0.8 (Apache-2.0). Use static Embind
// wrappers under CSP and keep the bundled model in memory, not IndexedDB.
module.exports = function bundle(runtime) {
  const token = "var WorkerFactory = createBase64WorkerFactory('";
  const encoded = runtime.split(token)[1].split("'")[0];
  let worker = Buffer.from(encoded,'base64').toString();
  function replaceFunction(name, fn) {
    const start = worker.indexOf('function '+name+'(');
    const end = worker.indexOf({createNamedFunction:'}var emval_free_list', craftInvokerFunction:'}function heap32VectorTo', __emval_get_method_caller:'}function __emval_'}[name],start);
    if(start<0 || end<0 || end-start>4000) throw Error('Unexpected runtime '+name);
    worker = worker.slice(0,start)+fn.toString()+worker.slice(end+1);
  }
  replaceFunction('createNamedFunction',function createNamedFunction(name,body){
    return Object.defineProperty(function(){'use strict';return body.apply(this,arguments)},'name',{value:makeLegalFunctionName(name)});
  });
  replaceFunction('craftInvokerFunction',function craftInvokerFunction(name,types,cls,invoke,target){
    const first = types[1]!==null && cls!==null ? 1 : 2;
    const args = types.slice(first), stack = args.some(type=>type.destructorFunction===undefined);
    return function(...values){
      if(values.length!==types.length-2) throwBindingError(name+' argument count mismatch');
      if(first===1) values.unshift(this);
      const destructors=stack?[]:null;
      const wired=args.map((t,i)=>t.toWireType(destructors,values[i]));
      const result=invoke(target,...wired);
      if(stack) runDestructors(destructors);
      else args.forEach((t,i)=>t.destructorFunction?.(wired[i]));
      if(types[0].name!=='void') return types[0].fromWireType(result);
    };
  });
  replaceFunction('__emval_get_method_caller',function __emval_get_method_caller(count,ptr){
    const [ret,...types]=__emval_lookupTypes(count,ptr);
    return __emval_addMethodCaller(function(handle,name,destructors,address){
      const values=types.map(t=>{const value=t.readValueFromPointer(address);address+=t.argPackAdvance;return value});
      const result=handle[name](...values);
      types.forEach((t,i)=>t.deleteObject?.(values[i]));
      if(!ret.isVoid)return ret.toWireType(destructors,result);
    });
  });
  worker=worker.replace('this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);','').replace('return this.Vosk.syncFilesystem(true);','return Promise.resolve();').replace('return this.Vosk.syncFilesystem(false);','return Promise.resolve();').replace('this.model.delete();','this.model?.delete();');
  worker=worker.replace(/const modelPath = storagePath .*?;/,'const modelPath = storagePath + "/cn";');
  new Function(worker);
  return runtime.replace(encoded,()=>Buffer.from(worker).toString('base64'));
};
