/* global window, addEventListener, performance, HTMLMediaElement, HTMLAudioElement, AudioBufferSourceNode, AudioContext */
// Observe the audio graph in the test document, without microphone access.
;(() => {
  const signal=window.firstSignal={}
  addEventListener('pointerdown',()=>{signal.firstTap??=Math.round(performance.now())},true)
  if(typeof AudioContext==='undefined'||!AudioContext.prototype.createAnalyser||typeof AudioBufferSourceNode==='undefined'){
    const play=HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play=function(){
      if(this instanceof HTMLAudioElement){
        signal.firstStart??=Math.round(performance.now())
        signal.native=true
        this.addEventListener('error',()=>{signal.error=this.error?.code},{once:true})
        this.addEventListener('playing',()=>{signal.running=true},{once:true})
      }
      return play.call(this)
    }
    return
  }
  const buffer=AudioContext.prototype.createBuffer
  AudioContext.prototype.createBuffer=function(...args){
    signal.firstBuffer??=Math.round(performance.now())
    return buffer.apply(this,args)
  }
  const analyser=AudioContext.prototype.createAnalyser
  AudioContext.prototype.createAnalyser=function(...args){
    signal.graph??=Math.round(performance.now())
    return analyser.apply(this,args)
  }
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
    if(this.context instanceof AudioContext&&!signal.firstStart){
      const context=this.context
      signal.firstStart=Math.round(performance.now())
      signal.firstOffset=Math.round(1000*((args[0]??0)-context.currentTime))
      signal.sampleRate=context.sampleRate
      signal.running=context.state==='running'
      context.addEventListener('statechange',()=>{signal.running||=context.state==='running'})
    }
    return start.apply(this,args)
  }
})()
