# adel-simulator: change log

## 2026-12-12 · Run the course programs in ADEL

**Baseline**

The comparison uses [adel-simulator.html](adel-simulator.html) as captured before this revision in `_site/revamp/core/adel-simulator.html`.

### Open a compact workspace on request

The course query enables a compact layout with the registers above the editor and machine words. The editor and machine words stack on a phone. Students can still use the simulator menus and display the datapath.

**Before**

```css
.top-panels{
  display:grid;
  grid-template-columns:minmax(280px,var(--panel-0,1fr)) 16px minmax(340px,var(--panel-1,340px)) 16px minmax(252px,var(--panel-2,252px));
  gap:0;
  margin-bottom:0;
  align-items:stretch;
}
```

**After**

```css
.chapter-lab .top-panels {display:grid;grid-template-columns:1fr 1fr;gap:8px}
```

### Keep course drafts separate

The chapter has its own draft key. Loading an edited draft restores the saved source and devices. Matching filenames select the corresponding menu entry. The standalone simulator retains its original key.

**Before**

```js
const ASSEMBLY_DRAFT_KEY = 'adel-processor.assembly-draft.v1';
```

**After**

```js
const chapterLab = new URLSearchParams(location.search).get('course') === 'io';
  const ASSEMBLY_DRAFT_KEY = chapterLab
    ? 'adel-processor.course-io-draft.v1' : 'adel-processor.assembly-draft.v1';
```

### Load a program together with its devices

Previously the startup path restored the ordinary draft. The new course path offers nine programs. It uses the existing assembler, register model and source replacement dialog. The chapter starts with two LEDs when its draft is empty.

**Before**

```js
signals = evaluate();
  initializeAssemblyDraft();
```

**After**

```js
if (chapterLab) initializeChapterLab();
  else initializeAssemblyDraft();
```

### Match each exercise to the hardware

The existing template loader prepares the assembly editor. The course loader also sets the device and speed. The pushbutton example connects R2 to buttons and R3 to a hexadecimal display. It checks the lowest bit first.

**Before**

```js
function prepareProgramForEditor(source,{fileName='adel-program.asm',exampleKey=null}={}){
    sourceLoadSequence++;
    stopFreeRun();
```

**After**

```js
function load(){
      const [name,device,code] = labs[select.selectedIndex];
      if(device==='freeplay'){
        freePlaySlots = [createFreePlaySlot('buttons',2),createFreePlaySlot('hex7seg',3)];
      }
      els.freeRunSpeed.value = device==='freeplay' ? 60 : 10;
      updateFreeRunSpeedUi();
      setIoConfig(device);
      prepareProgramForEditor(code,{fileName:name.toLowerCase().replaceAll(' ','-')+'.asm'});
      document.getElementById('datapathScroll').scrollTop = 0;
    }
    bar.querySelector('button').addEventListener('click',()=>requestSourceReplacement(load));
```

### Compatibility and checks

Use `?course=io` for Chapter 7. The base URL still uses the standard startup path. Course edits share one local draft per origin. Save an assembly file to keep multiple versions.

I opened [chapter mode](http://127.0.0.1:53056/adel-simulator.html?course=io) and the [ordinary simulator](http://127.0.0.1:53056/adel-simulator.html) in headless Chrome. I checked the compact view at 320 and 890 pixels. All nine programs assembled and ran. I verified the LED patterns, letters, all eight buttons, simultaneous button priority and a press and release during continuous execution. I also checked both counters, the three algorithms and the edited program that retains 0x18 after release. The course draft and device setup survived reload. Canceling replacement kept the edit, and the ordinary simulator retained its own source.

The [rendered chapter](http://127.0.0.1:56637/pages/introEEEComputing/07-programs-and-algorithms.html) also passed the frame and page width checks at 330, 360 and 1370 pixels. I verified that expanding the larger workspace and returning to the chapter preserved its state. These temporary loopback servers have stopped.
