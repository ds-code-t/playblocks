# Shared utilities

Generated from `src/modules.json` (`npm run backbone`); do not edit by hand. Each is the one place its job is done: use it, and never write a copy of it in another module (`npm run check:boundaries` finds the known copies). A new shared utility is a module with `shared` in `src/modules.json`.

## `backbone` (`src/backbone/index.ts`)

The grammar: the one reader of a step sentence and of a thing (`read`, `readAs`, `readThing`), the one writer of a reading (`writeReading`), and the definitions they read by. A refusal says what the reader did not know in its `unknown`, so nothing reads its message for it, by any pattern.

Public names: `ABOUT`, `actsOn`, `Asked`, `build`, `buildTables`, `checkExamples`, `Compiled`, `Definitions`, `DEFINITIONS`, `endAt`, `Engine`, `engineFor`, `EXAMPLE`, `EXAMPLES`, `filledIn`, `hashOf`, `KIND_LABELS`, `kindNames`, `KINDS`, `kindsOf`, `kindsThatRead`, `kindsWritten`, `lacks`, `lex`, `loadProject`, `lookup`, `memberWords`, `misfits`, `onProjectGrammar`, `ops`, `parse`, `phraseStarts`, `phraseText`, `PROJECT_PARTS`, `ProjectDefinitions`, `projectProblem`, `prove`, `proveProject`, `quotedIn`, `QUOTES`, `read`, `Reading`, `readingEnd`, `ReadingNode`, `readPieces`, `readStored`, `readThing`, `REFUSED`, `saidOf`, `SaidOf`, `scopes`, `show`, `SLOT_KINDS`, `slotTakes`, `slotWritten`, `Source`, `TagDef`, `tagLibrary`, `TakenOut`, `takes`, `TEMPLATE_PARTS`, `TemplateDef`, `TEMPLATES`, `timeOfClaim`, `typeWord`, `unknownNames`, `Unmeant`, `withProject`, `WORD_KIND_PARTS`, `WORD_PARTS`, `WordDef`, `WORDS`, `wordsFor`, `wordSlots`, `wordsOffMenus`, `wordsTagged`, `wordsThatRead`, `writeNode`, `writeReading`.

Never by hand: `is not a known`.

## `data` (`src/data/index.ts`)

The files of a project's data, and every file of code a person writes that PlayBlocks reads without running it: a settings block and a definition (`define(<kind>, <name>, { … })`). They are read from their text (`readBlockFile`, `readDefinitionFile`; `plainValue` for one value) and written back with only what changed (`writeBlockFile`, `writeDefinitionFile`). And the running test, for the code that asks (`currentTestInfo`): none for what a test left running once it is over, since the one Playwright names is another's by then.

Public names: `adaptDelta`, `allFlows`, `applyChanges`, `AsyncDefinitionNeeded`, `beginDefinitionAttempt`, `BESIDE`, `blockCall`, `cache`, `cameAs`, `canonicalTreeNames`, `catalog`, `catalogEntry`, `catalogKeys`, `catalogMap`, `changesOf`, `changeValue`, `checkTreeNames`, `codeGiven`, `copyKept`, `currentScope`, `currentTestInfo`, `data`, `dataFile`, `DataFixtures`, `DataHandle`, `dataRoot`, `defines`, `defineValue`, `DefinitionContext`, `DefinitionFn`, `DefinitionText`, `Delta`, `DeltaChange`, `deltaStatus`, `ElementHeld`, `enclosingBlocks`, `endDefinitionAttempt`, `EndSignal`, `entryValue`, `expect`, `Failure`, `findNamed`, `flow`, `Flow`, `FlowCall`, `FlowInput`, `flowNamed`, `flowNames`, `FlowOptions`, `flowsIn`, `followRunMap`, `fromJson`, `gather`, `generate`, `getTestScope`, `getWorkerScope`, `globalDefinition`, `HEAP_VALVE_DEFAULT`, `heapUse`, `holdDefinitions`, `IGNORED`, `importsOf`, `Inputs`, `InputSets`, `isDelta`, `isLargeRef`, `isMissing`, `isOwnCode`, `isWrittenValue`, `keyedOf`, `KIND_FOLDERS`, `link`, `longText`, `LongTextOptions`, `lookUp`, `makeDelta`, `mapNamed`, `markLoop`, `maskError`, `matching`, `namedElement`, `NamedElement`, `nameElement`, `onDefinitionUse`, `onFlowCall`, `onFlowFail`, `onFlowStart`, `onGives`, `onHeapRelief`, `onInput`, `onNamedFallback`, `onSave`, `onScopeEnd`, `onSecretValue`, `onSkip`, `onStepMeta`, `onStepRecord`, `onStepRun`, `originalAt`, `ownRunFolder`, `parentMap`, `parsePath`, `patchText`, `pathHead`, `plainValue`, `putBack`, `readBlockFile`, `readDefinitionFile`, `readTree`, `recordOf`, `refuseLeftOver`, `registerFileShape`, `relieveHeap`, `renameKeyAt`, `renameOwnKey`, `resetCatalog`, `resetHeapValve`, `resetLayers`, `resetScopes`, `resetTree`, `returned`, `rootOf`, `rowsToRun`, `RUN_DATA_ENV`, `runData`, `runInScope`, `runMap`, `runMapChanged`, `runMapToSend`, `runNames`, `runningStep`, `runOf`, `runStoreFile`, `runWithNoKey`, `Saved`, `savePlain`, `saveToRun`, `saveValue`, `Scope`, `scopeDefinition`, `selectPath`, `selectTreePath`, `setLoopPass`, `setOverride`, `setSoftHooks`, `SettingsBlock`, `settleDefinition`, `setValue`, `softError`, `sourceOf`, `step`, `StepOptions`, `stepRefs`, `strictRoot`, `syncPost`, `table`, `TableOptions`, `tell`, `tellNoKey`, `tellRun`, `tellsTitles`, `test`, `TextChange`, `TextFormat`, `thingKept`, `toJson`, `treeNameClashes`, `treeNameKey`, `treeNames`, `treeValue`, `undefineValue`, `unexportedDefinition`, `updateRunMap`, `useFill`, `useHeapValve`, `useMasterScope`, `useNamedFallback`, `useRow`, `useSaveSeal`, `useStepRunner`, `useStoredSecrets`, `useTable`, `ValueMap`, `walk`, `withScope`, `writeBlockFile`, `writeDefinitionFile`, `writeKept`, `writeMatches`, `WrittenMap`, `WrittenValue`, `wrongNames`, `yaml`.

Never by hand: ``export default define(`, `'export default define(`, ``export default profile(${`, Playwright asked which test runs (`test.info()`).

## `driver-browser` (`src/driver-browser/index.ts`)

Every picture of a browser page. A stored picture of the window (`shot`) is DevTools' capture from outside, with no clip, so the page cannot notice it; a part is cut from it, what must not show is painted over it (`boxesShowing` finds where a text shows, from outside) and it is resized on this computer, never in the page. The live picture (`livePicture`) is DevTools' screencast, sent when the screen changes. Only a picture beyond the window (`fullPage`) is taken by Playwright, the caret left as it is. Every read or input through DevTools goes through the page's kept session (`outside`, `kept`), which is never closed: closing a session on a page takes its virtual passkey devices with it. Every gesture given to a page, by ref or by locator, is given by `giveGesture`. The browser driver, a frame's drawing read from outside, and opening the Drawable copy and its views live here too.

Public names: `backendOf`, `backendOfFound`, `boxesShowing`, `BrowserDriver`, `coverOver`, `documentOf`, `DrawnParts`, `engineIn`, `EVERYWHERE`, `frameDrawing`, `giveGesture`, `goInHistory`, `inMiddleOf`, `inParts`, `kept`, `livePicture`, `openCopy`, `otherSizes`, `outside`, `pageVariants`, `paintedOver`, `PictureBell`, `PictureBox`, `samePlaces`, `screenPictures`, `setPictureCover`, `shot`, `sizesLine`, `smallPicture`, `SmallPicture`, `smallPictures`, `Sought`, `tryVariants`, `Unshown`, `useMaskedWords`, `windowOf`, `worldEngine`, `WorldEngine`.

Never by hand: `page.screenshot(`, `Page.captureScreenshot`, `Page.startScreencast`.

## `lexicon` (`src/lexicon/index.ts`)

Every value read as a kind of value, and every two compared: a number, a date, a time, an amount of time, money, a colour and the rest are read from text only by their value types (`readValue`, `plainOf`, `convert`, `isOf`; `durationMs` and `dateOf` for code that wants milliseconds or a Date), found in a text by `valuesIn`, and compared by `compare`. The locale, the blanks and the project's own types apply everywhere because this is the one place they are asked.

Public names: `Adapter`, `adverbDef`, `asKind`, `asksThing`, `BLANKS`, `cameSaid`, `Check`, `checkQuantifiedSlots`, `Claim`, `compare`, `comparesValues`, `convert`, `coreOverrides`, `CountWord`, `countWordOf`, `DataNode`, `dataText`, `dateOf`, `DEFAULT_MODIFIER`, `defineDataSplit`, `defineMeaning`, `defineValueType`, `definitionOf`, `DURATION_UNITS`, `durationMs`, `durationWords`, `eachNamed`, `Evaluator`, `everyNth`, `FAILURE_WAYS`, `fillsSlot`, `Filter`, `formByRule`, `foundName`, `foundNothing`, `FoundValue`, `IfItFails`, `isBareNumber`, `isBlankValue`, `isCount`, `isDataType`, `isKindOfValue`, `isNotComparable`, `isNotThere`, `isOf`, `isPlural`, `isValue`, `itemsHeld`, `Kept`, `keptAs`, `KeptThing`, `kindsHeld`, `listHolds`, `localeNow`, `lookIn`, `LoopHead`, `meansAnew`, `MEMBER_PARTS`, `memberDef`, `MemberDef`, `memberForms`, `memberRead`, `Members`, `membersOf`, `modifierNames`, `namePattern`, `neverFound`, `noMember`, `notAdded`, `notComparable`, `notFilled`, `OfKind`, `ofWords`, `Operand`, `ORDER_WORDS`, `PartFilter`, `partOf`, `pickPosition`, `placesThing`, `plainOf`, `pluralOf`, `plus`, `Position`, `profilesInForce`, `ReadAs`, `readAsOf`, `readsMember`, `readThrough`, `readValue`, `referencesToThings`, `refused`, `removeValueType`, `resetDefinitions`, `resetDefinitionsFrom`, `resetValueTypes`, `RuleForm`, `saidRead`, `severalFit`, `shippedMeanings`, `shippedValueType`, `shippedValueTypes`, `sizeBytes`, `Slot`, `spanUnit`, `standsFor`, `Sum`, `TEXT_WORDS`, `textMatches`, `textOf`, `Thing`, `thingIsNoValue`, `TypedValue`, `typeOf`, `unitFamily`, `useBlanks`, `useHandingOn`, `useLocale`, `useProfilesInForce`, `useStructures`, `Value`, `VALUE_CODE_PARTS`, `VALUE_PARTS`, `ValueList`, `valueMembers`, `valuesIn`, `valueTypeDef`, `ValueTypeDef`, `valueTypeNames`, `valueTypeProfiles`, `valueTypeTags`, `whyNot`, `withData`, `withProfiles`, `writtenAlike`, `writtenAs`, `writtenByOf`, `wrongExamples`, `wrongMembers`, `zipExists`, `zipState`.

Never by hand: a pattern of the units of time, a table of the units of time, a table of the units of data, a date read by JavaScript, a number told by whether JavaScript reads one, a number JavaScript makes of a text, a number told by a pattern of digits.

## `own` (`src/own/index.ts`)

What PlayBlocks itself costs a test: its own work is timed where it is done (`own`, by part: `OWN_PARTS`) and goes on the phrase that caused it (`counted`) or on the test, with the DevTools calls it made. `runCost` sums a run's log up, and `costText` says a cost in a line. Every DevTools session is opened here (`openSession`), so every call is counted. A frame's own ends when the frame leaves its process, so whoever keeps one asks `keptSessions`, which takes it again as the frame goes on.

Public names: `Account`, `beginTest`, `climbOf`, `Cost`, `costsNow`, `costText`, `counted`, `endTest`, `Heap`, `keptSessions`, `KeptSessions`, `middle`, `openSession`, `own`, `partsText`, `PhraseCost`, `profileEnds`, `profileStarts`, `runCost`, `runCostText`, `TestCost`, `timeText`.

Never by hand: `newCDPSession`, `newBrowserCDPSession`, a frame's DevTools session opened by hand (`openSession(frame)`).

## `paths` (`src/paths/index.ts`)

Every path that is stored, written by a person (a step, a data file, a template) or sent to another machine: the "/" form PlayBlocks stores, a written path checked and resolved for the machine and OS it is meant for (with an explicit message when it cannot be used there), a program to open, and a Windows command line built from a list of arguments. Paths that stay on this computer otherwise use Node's own path tools.

Public names: `forTarget`, `local`, `LOCAL_OS`, `osOf`, `pathKind`, `pathProblem`, `programFor`, `relativePosix`, `TargetOs`, `toPosix`, `windowsCommandLine`.

Never by hand: `replaceAll('\\', '/')`, `replace(/\\/g, '/')`, `split(sep).join('/')`.

## `records` (`src/records/index.ts`)

A run record: how it is written and read, the run a reference leads to (`runOf`), the name that leads to a run (`ptrOf`), the words a person read on its pages (`readScreen`), and its short name, `r` and four characters (`runPointer`). They come from the end of Playwright's test id: its start is the file's, the same for every test in it.

Public names: `branchFrom`, `brief`, `callsNow`, `classifyError`, `cleanUp`, `clearLooseFlags`, `compareGrids`, `cropPic`, `currentStepPath`, `decodePicture`, `DEFAULT_SIGNALS`, `DiffStep`, `diverge`, `dropUnread`, `effectiveSignals`, `entity`, `Entry`, `ENTRY_GROUPS`, `entryLine`, `entryRows`, `eventsAfter`, `failedStep`, `findLaunch`, `Flag`, `flagsNow`, `flagStep`, `git`, `gridOf`, `hamming`, `harOf`, `HarRow`, `history`, `HistoryRun`, `Hit`, `inRun`, `launchDiff`, `Library`, `libraryFile`, `listLaunches`, `listRecords`, `liveEntries`, `LiveTarget`, `liveTargetNow`, `localResults`, `lookedForAt`, `momentAt`, `momentsOf`, `newLaunchId`, `onCutSecrets`, `onHeldSecrets`, `onSecretValues`, `openHistory`, `openLibrary`, `otelOf`, `ownMatchProblem`, `paletteCloseness`, `pct`, `perfettoOf`, `PictureIn`, `PictureMode`, `pictureOfStep`, `PictureOut`, `PicturePolicy`, `pinLaunch`, `placesOf`, `PlayBlocksReporter`, `pointersOf`, `pruneOnce`, `pruneRecords`, `ptrOf`, `readCleanUp`, `readLog`, `readScreen`, `recordDir`, `recordError`, `recordEvent`, `regionDiff`, `REPORTER_PATH`, `restore`, `RESULTS_DIR`, `resultsDir`, `RUN_REF`, `RUNNERS_PICTURE`, `runOf`, `runPointer`, `RunRecord`, `Said`, `saidBy`, `saidOn`, `scanLog`, `scanOwn`, `scanPictures`, `scanText`, `ScreenWords`, `scriptVersion`, `sha12`, `shortHash`, `shotFile`, `SIGN_NAMES`, `SIGNAL_SCAN_DEFAULTS`, `SignalDef`, `signalRows`, `SignalScan`, `signsIn`, `slug`, `spans`, `STEP_PICTURE`, `streamFiles`, `tagTest`, `unfilledDetail`, `unresolvedMode`, `UnresolvedMode`, `useLiveTarget`, `VISUAL_DEFAULTS`, `VisualSettings`, `When`, `whenNow`, `whereProblem`, `zip`, `ZipEntry`.

Never by hand: `test.id.slice(0,`, `test_id.slice(0,`, `testId.slice(0,`, `test?.id ?? '').slice(0,`.

## `registry` (`src/registry/index.ts`)

Every operation (`defineOp`: its parameters, tags and reply envelope), every axis of the tags with what each value means (`TAG_AXES`), the level of a part and the one rule that refuses one that needs more than the level in force (`mayRun`), every error a person or agent sees (`PbError`: a code, a message, and a tentative possible cause), how far one text is spelt from another, behind every "did you mean" (`editDistance`), whether a name is said with `a` or `an` (`withArticle`, `takesAn`), and a text of an app told short, in a message, a log or a record: its secrets masked while they are whole, then cut between two words (`toldShort`, `valueShort` for a value, `keptShort` for one that is looked for again as it stands).

Public names: `asLines`, `betweenWords`, `checkDefinition`, `codeText`, `CodeText`, `DefEntry`, `define`, `DefinedAt`, `defineKind`, `defineOp`, `Definition`, `editDistance`, `Envelope`, `ERROR_CODES`, `gateLevels`, `GUIDE_LAYERS`, `GuideLayer`, `highest`, `holdsCode`, `Impact`, `inHost`, `invoke`, `invokeActor`, `InvokeOptions`, `invokeSurface`, `isCode`, `isHumanOp`, `keptShort`, `KindDef`, `KindEntry`, `kindId`, `KindKeeping`, `KindPart`, `kinds`, `KindWrite`, `later`, `lazyModule`, `Level`, `LEVELS`, `masked`, `mayRun`, `missingPlaywright`, `moreOfKind`, `noteTrialCall`, `OP_GROUPS`, `OpContext`, `OpDef`, `opEntry`, `OpTags`, `Params`, `ParamSpec`, `partProblems`, `partsOf`, `partsOfKind`, `PbError`, `ProgressNote`, `raceSignal`, `Reach`, `reaches`, `Registry`, `servedKind`, `SHARED_PARTS`, `surface`, `Surface`, `SURFACES`, `TAG_AXES`, `tagString`, `takesAn`, `tellAs`, `toErrorInfo`, `toldShort`, `TrialCall`, `unexplained`, `useTextMask`, `validate`, `valueShort`, `Where`, `withArticle`, `Written`.

Never by hand: `[i - 1] === b[j - 1]`, `'an' : 'a'`, a text cut short by hand in what is told (`${text.slice(0, 80)}…`).

## `spec-steps` (`src/spec-steps/index.ts`)

Where the step sentences of a file are: every step call of a TypeScript or JavaScript text in the order written (`stepCalls`), each with its sentence, its line and place, its options, its nested steps and the grammar the blocks around it give; and the step call a statement is (`stepCallAt`). The one place that knows the calls that hold a step sentence by name: a pattern or a syntax walk that finds them for itself is a copy.

Public names: `StepCall`, `stepCallAt`, `stepCalls`.

Never by hand: `pb\(`, `pb\\(`, `pb(?:`, `=== 'pb'`.

## `steps` (`src/steps/index.ts`)

How a step names an element (`nameElement` in `naming.ts`): the words that, read by the grammar, find exactly that element on its frame. Whatever turns an element into a step asks here, the page scripts through `frames.pick`: a name written from an element's role is a second namer, which drifts from what a step finds.

Public names: `acquire`, `actingAs`, `ActorDef`, `afterTest`, `always`, `attempt`, `auditPage`, `bindLine`, `canvasTextRecorder`, `captureScreen`, `chainTo`, `checkClip`, `checkPage`, `chooseOn`, `compareWords`, `contextIn`, `copiedFrom`, `defineActor`, `definitionInForce`, `definitionsAnywhere`, `definitionsOf`, `describeText`, `desktopDriver`, `DriverHost`, `eachRow`, `ensure`, `ensureProfile`, `ERROR_KINDS`, `expect`, `failureSlot`, `fileDefines`, `FlowDeclared`, `flowFiles`, `flowTests`, `flowTestsFile`, `frozenStore`, `giveText`, `handsDownSubject`, `hasPicture`, `IF_FORMS`, `IfItFails`, `inBackground`, `innermost`, `itReachProblems`, `keptFrame`, `keptTrace`, `keptWindow`, `keyOf`, `KeysBySystem`, `kindsHere`, `layersOf`, `LedgerEntry`, `ledgerQuery`, `ledgerWrite`, `likelyAct`, `likenessStep`, `loadActorFiles`, `loadDefinitions`, `locateOn`, `lock`, `LockOptions`, `log`, `LOG_TYPES`, `LogOptions`, `longText`, `machineName`, `maskedFile`, `nameElement`, `nameOfGone`, `needDefinitions`, `needProfile`, `notePersonInput`, `onFailure`, `onHardFailure`, `onPass`, `onSoftFailure`, `ops`, `optionsStep`, `ownDefinition`, `parked`, `parseSentence`, `pathWords`, `pb`, `PbOptions`, `phraseForms`, `PhraseRan`, `PickedAct`, `pickedNode`, `Plan`, `profileChain`, `profileFolders`, `profileSettings`, `projectFunctions`, `quietProblems`, `readAxTree`, `readCheck`, `readClaim`, `readPieces`, `readQuery`, `readUnder`, `RECORD_BASE`, `recordCanvasText`, `recordIfFails`, `registerHealthCheck`, `removeDefinition`, `repeat`, `REPEAT_SLOTS`, `RepeatOptions`, `revealOn`, `rewrite`, `runOnDriver`, `RunParts`, `runPartsOf`, `runProblems`, `runSentence`, `runWords`, `said`, `savePlaces`, `screen`, `ScreenOptions`, `serviceSettings`, `shortcutList`, `softly`, `StepAction`, `stepDefinitions`, `stepEngine`, `StepMode`, `stepSaying`, `strayDefinitions`, `tagFits`, `test`, `throttle`, `toldPage`, `toolDefinitions`, `track`, `Tracked`, `trackedValues`, `TrackRole`, `typeSlips`, `underProfile`, `underTheHood`, `unexported`, `unsureFormProblems`, `usePage`, `valueMap`, `ValuePlace`, `valueTypesRefused`, `verbRead`, `verify`, `waitFor`, `walk`, `wentTo`, `WHENEVER_ON`, `wheneverLine`, `windowHolds`, `withBlockGrammar`, `withFailure`, `works`, `writeDefinition`, `writtenAxTree`, `writtenDefinition`.

Never by hand: an element named in a text (`click the ${q(name)} …`).

## `watch` (`src/watch/index.ts`)

Whether, where and how a page changed: the one change feed of a page (`feedOf`), which reads Chrome's counters from outside and keeps the one observer a page may carry. Every script of PlayBlocks' own that runs unseen in a tab is put there by `IsolatedWorld`. The watch stream of a page lives here too.

Public names: `ChangeEntry`, `codeOf`, `counterDelta`, `diagnose`, `diffDigest`, `digestNames`, `digestStorageState`, `EMPTY_DIGEST`, `feedMarksSource`, `feedOf`, `FeedStamp`, `hashText`, `HolderName`, `IsolatedWorld`, `lettersOf`, `NamedHash`, `readSample`, `redactText`, `setWatchMasker`, `Sought`, `StateDigest`, `StepCounters`, `STORED_KINDS`, `Watch`, `WatchInput`, `WatchRow`, `WatchStep`, `watchTimeline`, `WorldAt`.

Never by hand: `Page.createIsolatedWorld`, `Runtime.addBinding`.

## `win-helper` (`src/win-helper/index.ts`)

Every call into Windows: the Windows helper program, one request per line (`helperOnce` for a single answer, the driver's backend for a session). Nothing starts PowerShell, cmd or a script host.

Public names: `asciiJson`, `HELPER_FILE`, `helperExe`, `helperOnce`, `helperSpawnOptions`, `missingHelper`, `startFailure`.

Never by hand: `powershell.exe -`, `-ExecutionPolicy`, `Add-Type`.
