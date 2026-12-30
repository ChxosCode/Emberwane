# Product scope source index

[Inventory and approved decisions](../product-scope.md) · [Application shell](../../src/App.vue) · [Startup](../../src/main.ts) · [System ownership](../architecture.md#ownership)

This index maps the application at `7ae7f74` to the [approved target](../product-realignment.md). Each Vue component under `src/components` has one primary listing, including shared components. The application shell also owns controls directly. Follow the IDs to distinguish the consumer decision from any remaining simulation, playback and recovery responsibilities. Component links document the baseline and imply no file deletion.

## [Observation and discovery](observation.md)

- **O01–07 · Opening and setup** [ObservationHint](../../src/components/ObservationHint.vue) · [ObservationDialog](../../src/components/ObservationDialog.vue) · [ObservationFields](../../src/components/ObservationFields.vue) · [ObservationPreview](../../src/components/ObservationPreview.vue)
- **O08–09 · Astronomical readings** [CarbonAstronomy](../../src/components/carbon/CarbonAstronomy.vue)
- **O10–15 · Look and navigate time** [CameraPanel](../../src/components/CameraPanel.vue) · [CompassStrip](../../src/components/CompassStrip.vue) · [CarbonFooter](../../src/components/carbon/CarbonFooter.vue) · [TransportBar](../../src/components/TransportBar.vue)
- **O16–18 · Browse and visit** [SkyPanel](../../src/components/SkyPanel.vue) · [CarbonHighlights](../../src/components/carbon/CarbonHighlights.vue) · [SkyFinder](../../src/components/SkyFinder.vue) · [ExploreSky](../../src/components/ExploreSky.vue)
- **O19–23 · Identify and orient** [CelestialOverlay](../../src/components/CelestialOverlay.vue) · [CelestialSelection](../../src/components/CelestialSelection.vue) · [SkyGuideControls](../../src/components/SkyGuideControls.vue)
- **O24–26 · Comets and return paths** [CometArtwork](../../src/components/CometArtwork.vue) · [CometReadings](../../src/components/CometReadings.vue) · [WorkspaceExits](../../src/components/WorkspaceExits.vue)

## [Sky and environment](environment.md)

- **E01–10 · Atmosphere, stars, planets and observer conditions** [ConditionsPanel](../../src/components/ConditionsPanel.vue)
- **E11–14 · Terrain and quality** [LandscapeSelect](../../src/components/LandscapeSelect.vue) · [HorizonProfile](../../src/components/HorizonProfile.vue) · [LandscapeStatus](../../src/components/LandscapeStatus.vue) · [LandscapeTransition](../../src/components/LandscapeTransition.vue)
- **E15–22 · Clouds** [CloudEditor](../../src/components/CloudEditor.vue) · [CloudPlacement](../../src/components/CloudPlacement.vue) · [CloudPresetControl](../../src/components/CloudPresetControl.vue) · [CloudQuality](../../src/components/CloudQuality.vue) · [CloudRange](../../src/components/CloudRange.vue)
- **E23–31 · Aurora and shared layer state** [AuroraPanel](../../src/components/AuroraPanel.vue) · [AuroraRange](../../src/components/AuroraRange.vue) · [LiveLayerHeader](../../src/components/LiveLayerHeader.vue)

## [Meteor observation and science](meteors.md)

- **M01–08 · Generated model and image** [SkyModelSelect](../../src/components/SkyModelSelect.vue) · [SkyDisplay](../../src/components/SkyDisplay.vue)
- **M09–15 · Recall and reporting** [EntryPanel](../../src/components/EntryPanel.vue) · [FeaturedActions](../../src/components/FeaturedActions.vue) · [SkyTimeline](../../src/components/SkyTimeline.vue) · [TimelinePicker](../../src/components/TimelinePicker.vue) · [FlightDetection](../../src/components/FlightDetection.vue)
- **M16–23 · Flight** [FlightInspector](../../src/components/FlightInspector.vue) · [FlightDetails](../../src/components/FlightDetails.vue) · [FlightTools](../../src/components/FlightTools.vue) · [FlightPlot](../../src/components/FlightPlot.vue) · [RadiantStudy](../../src/components/RadiantStudy.vue)
- **M24–27 · Models and trials** [FlightModels](../../src/components/FlightModels.vue) · [ExperimentPanel](../../src/components/ExperimentPanel.vue) · [ExperimentImpact](../../src/components/ExperimentImpact.vue) · [FlightMass](../../src/components/FlightMass.vue) · [MaterialDetails](../../src/components/MaterialDetails.vue) · [BreakupPanel](../../src/components/BreakupPanel.vue)
- **M28–29 · Emission and composition** [EmissionPanel](../../src/components/EmissionPanel.vue) · [EmissionSpectrum](../../src/components/EmissionSpectrum.vue) · [CompositionEditor](../../src/components/CompositionEditor.vue) · [CompositionEvolution](../../src/components/CompositionEvolution.vue)
- **M30–33 · Presentation and trial integrity** [AppearancePanel](../../src/components/AppearancePanel.vue) · [IlluminationPanel](../../src/components/IlluminationPanel.vue) · [SurfacePanel](../../src/components/SurfacePanel.vue) · [FlightCalculationStatus](../../src/components/FlightCalculationStatus.vue) · [RestoreExperiment](../../src/components/RestoreExperiment.vue)
- **M34–36 · Train** [TrainControls](../../src/components/TrainControls.vue) · [TrainInspector](../../src/components/TrainInspector.vue) · [TrainTimeline](../../src/components/TrainTimeline.vue) · [TrainMetrics](../../src/components/TrainMetrics.vue) · [WindPresets](../../src/components/WindPresets.vue)
- **M37–40 · Recovery and study timing** [ObserverSwitch](../../src/components/ObserverSwitch.vue) · [RecoveryControls](../../src/components/RecoveryControls.vue) · [RecoveryInspector](../../src/components/RecoveryInspector.vue) · [RecoveryReadings](../../src/components/RecoveryReadings.vue) · [RecoveryTimeline](../../src/components/RecoveryTimeline.vue) · [TimelineAge](../../src/components/TimelineAge.vue)

## [Saved work](saved-work.md)

- **S01–08 · Scenario and library actions** [ScenarioHost](../../src/components/ScenarioHost.vue) · [ScenarioPanel](../../src/components/ScenarioPanel.vue) · [ScenarioLibrary](../../src/components/ScenarioLibrary.vue)
- **S09–13 · Preview and timeline** [ScenarioPreview](../../src/components/ScenarioPreview.vue) · [OpeningFields](../../src/components/OpeningFields.vue) · [OpeningTransport](../../src/components/OpeningTransport.vue) · [LinkedTimeline](../../src/components/LinkedTimeline.vue) · [EventFrame](../../src/components/EventFrame.vue)
- **S14–20 · First application and management** [FirstMeteor](../../src/components/FirstMeteor.vue) · [MeteorDialog](../../src/components/MeteorDialog.vue) · [MeteorHost](../../src/components/MeteorHost.vue) · [MeteorApply](../../src/components/MeteorApply.vue) · [MeteorActions](../../src/components/MeteorActions.vue) · [MeteorPlacement](../../src/components/MeteorPlacement.vue)
- **S17–20 · Applied events in the live sky** [CarbonComposition](../../src/components/carbon/CarbonComposition.vue) · [CarbonSequence](../../src/components/carbon/CarbonSequence.vue) · [CarbonMeteor](../../src/components/carbon/CarbonMeteor.vue)
- **S21–27 · Private work** shares the Library and the main shell. See [checkpoint signals](../../src/observer/checkpointSignals.ts), [scheduling](../../src/observer/checkpointScheduler.ts) and [reconstruction](../../src/observer/workspaceRestore.ts).
- **S28–32 · File review and transfer** [ScenarioFileReview](../../src/components/ScenarioFileReview.vue)

## [Shared interaction and reliability](shared.md)

- **X01–05 · Shell, navigation and readings** [CarbonHeader](../../src/components/carbon/CarbonHeader.vue) · [CarbonWorkspace](../../src/components/CarbonWorkspace.vue) · [UtilityShelf](../../src/components/UtilityShelf.vue) · [CurrentView](../../src/components/CurrentView.vue) · [ReadingValue](../../src/components/ReadingValue.vue)
- **X06–07 · Summaries and graphs** [ScientificSummary](../../src/components/ScientificSummary.vue) · [GraphTools](../../src/components/GraphTools.vue) · [GraphVisitBar](../../src/components/GraphVisitBar.vue)
- **X08–09 · Help and guides** [ObserverHelp](../../src/components/ObserverHelp.vue) · [HelpShortcuts](../../src/components/HelpShortcuts.vue) · [HelpStart](../../src/components/HelpStart.vue) · [GuideDownloads](../../src/components/GuideDownloads.vue)
- **X10–14 · Panel controls and alternative input** [PanelClose](../../src/components/PanelClose.vue) · [StudyFlyout](../../src/components/StudyFlyout.vue) · [StudyPlotActions](../../src/components/StudyPlotActions.vue) · [StudyTransport](../../src/components/StudyTransport.vue) · [WorkspaceFold](../../src/components/WorkspaceFold.vue) · [ChartReadings](../../src/components/ChartReadings.vue)
- **X15–16 · Validation and feedback** [ConfirmChange](../../src/components/ConfirmChange.vue) · [StudyFeedback](../../src/components/StudyFeedback.vue) · [ValidatedNumber](../../src/components/ValidatedNumber.vue)
- **X17–23 · Interruptions** [SkyInterruption](../../src/components/SkyInterruption.vue) · [SkyStatus](../../src/components/SkyStatus.vue)

[Research and verification](shared.md#research-production-and-verification) (X24–26) have separate entry points. A standalone comparison program is outside the component count. See [all guided destinations](observation.md#all-17-guided-destinations) for the corresponding visit dependencies.
