# @mapomodule/uikit [2.0.0-experimental.3](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-experimental.2...@mapomodule/uikit@2.0.0-experimental.3) (2026-12-14)

### Bug Fixes

- **uikit:** hide the menu language switch with a single language ([d7646ed](https://github.com/lotrekagency/mapo-new/commit/d7646ed5ee74e13eb6a9c7a25128e999bb63d099))
- **uikit:** read a media folder's parent given as an object ([18ac3e0](https://github.com/lotrekagency/mapo-new/commit/18ac3e040f42aa716c7fced5eae1d96e09a3d18c))
- **uikit:** rebuild the media breadcrumbs from the folder tree ([d92822f](https://github.com/lotrekagency/mapo-new/commit/d92822f89f764cc7c054607fa8aa74e0da5d9b9a))
- **uikit:** refresh media previews when the file changes ([43d6ba9](https://github.com/lotrekagency/mapo-new/commit/43d6ba975e8167ff8bf8629550c7e04a71a67762))
- **uikit:** save media metadata as translations and report save errors ([f67588c](https://github.com/lotrekagency/mapo-new/commit/f67588ca2048b901a10ff1d33b66b68b160d6c66))
- **uikit:** treat a parent folder without id as the media root ([09ea884](https://github.com/lotrekagency/mapo-new/commit/09ea8845412ec33acf53077b51a810300a6a6302))
- **uikit:** use the shared language switch in the media editor ([fd2876b](https://github.com/lotrekagency/mapo-new/commit/fd2876bbcd80c1b6aee91ca71a631ed983be9109))

### Features

- **uikit:** drag media and folders onto the folder tree ([6a0e0b8](https://github.com/lotrekagency/mapo-new/commit/6a0e0b86bd64da612bf0d765a01289f71502e3f3))
- **uikit:** find and remove media without the media manager ([5eb8c07](https://github.com/lotrekagency/mapo-new/commit/5eb8c0776279831dee2c777fdce72fd1aee1418f))
- **uikit:** limit the editable languages with contentLanguages ([07fc848](https://github.com/lotrekagency/mapo-new/commit/07fc84801fe5b4f0b14d311f541523b840e1b0c2))
- **uikit:** move media between folders ([fce77a6](https://github.com/lotrekagency/mapo-new/commit/fce77a6ce182594055b1b2cdbdd2a6de072032bf))
- **uikit:** move media folders ([0cb8f7d](https://github.com/lotrekagency/mapo-new/commit/0cb8f7de506c9343b883a7685302dca92e02d76a))
- **uikit:** show media folders as a tree ([f7c9bce](https://github.com/lotrekagency/mapo-new/commit/f7c9bce57a422b6b3ee237f499047b171866d404))
- **uikit:** show the list's bulk actions next to the search ([13687c5](https://github.com/lotrekagency/mapo-new/commit/13687c5ea888d7dae84a3cbcfbc1132a19162b54))
- **uikit:** tell a draft's parts when the draft is discarded ([694f691](https://github.com/lotrekagency/mapo-new/commit/694f691fa0a1084ae754661d5db1f24a612d2ccd))
- **uikit:** upload into the current folder from the gallery ([84125b0](https://github.com/lotrekagency/mapo-new/commit/84125b0bc6e92d828c7a1a646a77d041c40101a7))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-experimental.3
- **@mapomodule/i18n:** upgraded to 2.0.0-experimental.3

# @mapomodule/uikit [2.0.0-experimental.2](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-experimental.1...@mapomodule/uikit@2.0.0-experimental.2) (2026-11-13)

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-experimental.2
- **@mapomodule/i18n:** upgraded to 2.0.0-experimental.2

# @mapomodule/uikit [2.0.0-experimental.1](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@1.0.0...@mapomodule/uikit@2.0.0-experimental.1) (2026-11-12)

- feat(release)!: prepare for first 2.0.0.beta release \ BREAKING CHANGE: this is a completely rewritten version of mapo ([d906c8d](https://github.com/lotrekagency/mapo-new/commit/d906c8da8675bef2505ead5f744fd72fbf5acab2))

### Bug Fixes

- **build:** add build.config.ts, fix core module exports, update articles demo and migration guide ([84641fc](https://github.com/lotrekagency/mapo-new/commit/84641fc7026d19a0549fc8e6bd56ec580a2f2142))
- enable SSR transpilation and auto-import for Nuxt modules ([fe7da33](https://github.com/lotrekagency/mapo-new/commit/fe7da33e7795ca142dc13f791c8cd23f5c638490))
- **form:** prevent duplicate errors and show field labels ([59c492b](https://github.com/lotrekagency/mapo-new/commit/59c492bc5c0a9894abacd993808ff732506e1715))
- get media manager languages from media endpoint OPTIONS ([00eedab](https://github.com/lotrekagency/mapo-new/commit/00eedabcebf416f62cc5a638cc61e2330c358061))
- **i18n:** require @nuxtjs/i18n 10.6, which resolves the generated vue-i18n config in dev ([5545bcc](https://github.com/lotrekagency/mapo-new/commit/5545bccf4986373e5ee470e72aa65893561ab9b9))
- **lint:** add ts-expect-error descriptions, import computed, disable page-level rules ([8022549](https://github.com/lotrekagency/mapo-new/commit/8022549a14d3863ac13e182e5c1febb6e5a9d75d))
- **list:** fix stray syntax error; wire ActionDescriptor.dangerous to confirm and apply button ([12bbb86](https://github.com/lotrekagency/mapo-new/commit/12bbb86dc3ea703873e4fe8ff5c7177e4508aba5))
- **MapoList:** correct import path for FieldDescriptor and FieldRegistry types ([ceb90ba](https://github.com/lotrekagency/mapo-new/commit/ceb90ba55e341207164f1ca2abf139dcf7fad3aa))
- **mediamanager:** merge into $mapoMediaAdapter instead of re-providing it ([c9e72d6](https://github.com/lotrekagency/mapo-new/commit/c9e72d6c454028b9ec18008350f2aa82c0b7fb9f))
- **media:** unify upload request format using multipart policy ([e745941](https://github.com/lotrekagency/mapo-new/commit/e745941a5a6475bcfd8e6b3e2cca71c1c0146c4a))
- **media:** update upload URL handling to include CSRF token support ([71cd976](https://github.com/lotrekagency/mapo-new/commit/71cd976bfb8e6cd3ae3f5eea848b6a8aaa75ea95))
- **pagination:** rename page-size prop to items-per-page for clarity ([f9e2ffe](https://github.com/lotrekagency/mapo-new/commit/f9e2ffe51ad4d3c1f666b31c5ba29fdcf046f1f9))
- **release:** build packages from semantic-release prepare, not prepack ([e7f4327](https://github.com/lotrekagency/mapo-new/commit/e7f4327027ac4b4f1f430dfc35fb4669a7703c13))
- **typecheck:** resolve TS errors in core middleware, uikit module, and utils tsconfig ([7c51dcb](https://github.com/lotrekagency/mapo-new/commit/7c51dcba0065f90e7fee2fc9c21d8890e5ae3325))
- **uikit,form,utils:** resolve the router through Nuxt, not vue-router ([bf4aeb3](https://github.com/lotrekagency/mapo-new/commit/bf4aeb3d6fa4edad7b761cdb5f354152f74f603f))
- **uikit:** drop pending list URL writes when the list unmounts ([0677e73](https://github.com/lotrekagency/mapo-new/commit/0677e737670c99d7ceb5b8b8491de1658053b5e1))
- **uikit:** fix MapoList filters/sorting and endpoint query params ([ed7ce58](https://github.com/lotrekagency/mapo-new/commit/ed7ce581d95274c40a77280c1e4fd78b5f493233))
- **uikit:** gate bulk delete with model permissions ([d5cdf30](https://github.com/lotrekagency/mapo-new/commit/d5cdf30925cdbe91d10909c7fcedf6bef6ac367f))
- **uikit:** harden media drag reorder and checkbox handler types ([7463754](https://github.com/lotrekagency/mapo-new/commit/74637545bdd9f9dcda19685fab96310855e7c8b4))
- **uikit:** keep drafts of new records, per user and without noDraft fields ([fce9d38](https://github.com/lotrekagency/mapo-new/commit/fce9d38c1ad62b8e425ca3b3dc23671b214d339a))
- **uikit:** keep the detail actions busy until the page has gone back ([ad22c9d](https://github.com/lotrekagency/mapo-new/commit/ad22c9d43e861334c059b3228aa06a9d90558fc2))
- **uikit:** label the metadata fields of a file waiting for upload ([efd673e](https://github.com/lotrekagency/mapo-new/commit/efd673e1ec38874db79ccdd120ced2eb1233520c))
- **uikit:** make the list pager change page and keep the page from the URL ([240f36c](https://github.com/lotrekagency/mapo-new/commit/240f36c642bf3805cb8d856d116f378cc4e6c323))
- **uikit:** name the icon-only row buttons ([180301b](https://github.com/lotrekagency/mapo-new/commit/180301b3988316bf31a212845df477e438d30175))
- **uikit:** open the confirm dialog above the overlay that asks for it ([1b0317a](https://github.com/lotrekagency/mapo-new/commit/1b0317a35ddfd3010356115106e46222f5427e26))
- **uikit:** prevent duplicate $mapoMediaAdapter provide ([7a25f33](https://github.com/lotrekagency/mapo-new/commit/7a25f334f19a6ca97dff2d74b8b24b9b1acfe70d))
- **uikit:** relax generic constraint to T extends object; add atKey helper ([5e99416](https://github.com/lotrekagency/mapo-new/commit/5e9941636c97ec4f38c9115c2d3b690abf33008c))
- **uikit:** remove evicted toasts from snack store ([4e0379b](https://github.com/lotrekagency/mapo-new/commit/4e0379b380de14bd235ba78ef339b76310f7785a))
- **uikit:** set the built-in pages' layout in the route meta only ([bd5f8d5](https://github.com/lotrekagency/mapo-new/commit/bd5f8d5b4764565b54b9a22ed216837ca53c9c06))
- **uikit:** show the language select only above langThreshold, with one chevron ([4eff7ae](https://github.com/lotrekagency/mapo-new/commit/4eff7ae561f815558a93c3e8b959f505a267b70b))
- **uikit:** show the pointer cursor on enabled buttons ([294591a](https://github.com/lotrekagency/mapo-new/commit/294591a20e68ee506038e9957d8b3b1165ecec0d))
- **uikit:** sort lists from the column headers ([e4e84aa](https://github.com/lotrekagency/mapo-new/commit/e4e84aa701b52725f21c3d9c335b8852facb1805))
- **uikit:** tighten runtime typings and remove fragile #imports usage ([d4eab6e](https://github.com/lotrekagency/mapo-new/commit/d4eab6e8e5b411ac4ba7320b3f44b663018498d9)), closes [#imports](https://github.com/lotrekagency/mapo-new/issues/imports)
- **uikit:** use UFieldGroup for the media editor language switch ([624abb0](https://github.com/lotrekagency/mapo-new/commit/624abb0bfd557e49a61ac8588fa46c597401635a))
- update dependencies and improve module resolution for Pinia and TailwindCSS ([2c18c13](https://github.com/lotrekagency/mapo-new/commit/2c18c13161faf0c9986a2fe896cbe0ad3843461b))
- update package.json scripts to use prepack and switch dependencies to workspace ([c7d3abc](https://github.com/lotrekagency/mapo-new/commit/c7d3abc3eca338e50d1af8f93a4a59065a548a8b))

### Features

- added an experimental flat to produce the form directly from openapi schema in option call ([07fd8ca](https://github.com/lotrekagency/mapo-new/commit/07fd8cafdcda450c5c2c35cbccb0370de9801b0e))
- **ai:** add the AI settings page, with the user's preference and the check of a connection ([6aae15b](https://github.com/lotrekagency/mapo-new/commit/6aae15ba94b501da80c6d65252cc99975d518e68))
- **draft:** implement draft persistence for forms ([3e7c8b5](https://github.com/lotrekagency/mapo-new/commit/3e7c8b5d0491e05d9fd8ed7e9d13da87d0c68657))
- enhance form components with TypeScript improvements and formatting adjustments ([62b65dc](https://github.com/lotrekagency/mapo-new/commit/62b65dc43d9e89184119024e0f8df52093f04925))
- **exports:** add ./types subpath to all packages and create mapomodule aggregator ([a59be8a](https://github.com/lotrekagency/mapo-new/commit/a59be8aebc13b785936e862c59080b6caad99271))
- **form:** add field.before/after and group.before/after granular slots ([ebce314](https://github.com/lotrekagency/mapo-new/commit/ebce31452fb4ec8c6b4963beb67e78844a85104c))
- **form:** annotate fields from outside their descriptors ([da2e78e](https://github.com/lotrekagency/mapo-new/commit/da2e78e68464893bbe02cf84b26a52bb492eff30))
- **form:** describe a form as JSON Schema ([121e6f6](https://github.com/lotrekagency/mapo-new/commit/121e6f6ab6c0208490071944d18da125fc5b7dab))
- **form:** enhance form components with draft persistence and validation registration ([e25e4ce](https://github.com/lotrekagency/mapo-new/commit/e25e4cea21f3332d9c1215215069a812489e8be2))
- **form:** enhance language support and improve slot handling in form components ([130c26c](https://github.com/lotrekagency/mapo-new/commit/130c26cc924a8922750abde52baab147398ec4d1))
- **form:** improve form components with enhanced comments, refactoring, and draft handling ([23c62ad](https://github.com/lotrekagency/mapo-new/commit/23c62ad9684bd61275925040db6123b9a1c47bb7))
- **form:** update language switch component to include dropdown ([d35283b](https://github.com/lotrekagency/mapo-new/commit/d35283b53d754c421ba817e834e4127305a322e1))
- **form:** update README and package.json ([3a72f1c](https://github.com/lotrekagency/mapo-new/commit/3a72f1cfd664facda78721339a29781966ac63fc))
- **list:** narrow cell slot types via mapped type; add permissionModel prop ([9e8c65d](https://github.com/lotrekagency/mapo-new/commit/9e8c65d1a93addda945d82215058f38daf08a705))
- **MapoDetail:** update confirmation dialog methods for delete and unsaved changes ([5816317](https://github.com/lotrekagency/mapo-new/commit/58163178ee09087030ebe3ee2fb4b2db91be10d0))
- **module:** update module installation to resolve path dynamically ([3822ead](https://github.com/lotrekagency/mapo-new/commit/3822eadb88eea26007e9342d65621db839864d2a))
- **ui:** improve code formatting and readability across multiple components ([bac3d48](https://github.com/lotrekagency/mapo-new/commit/bac3d487be1c3a8a687c9ba533c2a51bff6a1dee))
- **uikit:** add an "all rows" page size to MapoList ([2924396](https://github.com/lotrekagency/mapo-new/commit/29243964e57ba5e88e315c7186693eda24acae58))
- **uikit:** add langThreshold prop and select menu fallback to MapoDetailLangSwitch ([8ca39f2](https://github.com/lotrekagency/mapo-new/commit/8ca39f2516e628e612679027ebef616881d99434))
- **uikit:** add list types ([ebd318b](https://github.com/lotrekagency/mapo-new/commit/ebd318b9bd5fa6b9b44d0d6c73ac5de171241981))
- **uikit:** add MapoDetail and MapoDetailLangSwitch ([8f63900](https://github.com/lotrekagency/mapo-new/commit/8f639001ec7470b9bcdee76b6562106e6064c4cd))
- **uikit:** add MapoList component system ([33b0687](https://github.com/lotrekagency/mapo-new/commit/33b06871bcc37b38658673190cfe00edbbf85f18))
- **uikit:** add Media Manager ([42c894d](https://github.com/lotrekagency/mapo-new/commit/42c894dbe0c9533db58c369624bfe808dffb07dc))
- **uikit:** add Menu Manager ([89e8410](https://github.com/lotrekagency/mapo-new/commit/89e8410ae81cce84f1a007b03128aec90b5ebe23))
- **uikit:** add Nuxt module with component registration, layouts, and MapoOverride hook ([24be1cc](https://github.com/lotrekagency/mapo-new/commit/24be1cc976ff0c2f3fb7863fe62181a57d1ab7ae))
- **uikit:** add onSaved() to the detail context, called after each save that succeeds ([c5453bf](https://github.com/lotrekagency/mapo-new/commit/c5453bf162fd08baed1c29620efee4077702898f))
- **uikit:** add shell components, layouts, login page, and base CSS ([355955c](https://github.com/lotrekagency/mapo-new/commit/355955c9dd88eb40b0dc7774a51cf9392c415819))
- **uikit:** add slots to MapoLogin and MapoSidebar shell components ([e420712](https://github.com/lotrekagency/mapo-new/commit/e420712ad3af133c32752750511143552f4325c4))
- **uikit:** expose the detail context to the components inside it ([9dd456e](https://github.com/lotrekagency/mapo-new/commit/9dd456e4cd57b7be8a47f318d2ba9a0756559326))
- **uikit:** forward tab slots in MapoDetail; fix confirm/snack API ([8b48575](https://github.com/lotrekagency/mapo-new/commit/8b48575c0762ba36169ea90261f24ff2ccaf498e))
- **uikit:** implement offline and hybrid modes in MapoList components ([2f8e1e2](https://github.com/lotrekagency/mapo-new/commit/2f8e1e21448961f53cacbc4b821106f5220002d7))
- **uikit:** let a detail page bring a field of its forms into view ([8d80a9c](https://github.com/lotrekagency/mapo-new/commit/8d80a9c0f405fbe77c2c93c9b6de20a4ecf78d69))
- **uikit:** let detail extensions keep their state in the draft ([29817c4](https://github.com/lotrekagency/mapo-new/commit/29817c406ecce8778278c925b23eab01353c065b))
- **uikit:** make ListColumn generic and improve cell slot typing ([3b30d96](https://github.com/lotrekagency/mapo-new/commit/3b30d9691e16f02e0011cdb7fc719e3f2ee1a8c8))
- **uikit:** make MapoList pagination configurable ([a17ae89](https://github.com/lotrekagency/mapo-new/commit/a17ae8973e21e4c8a61abb6c26f4f8889272dddc))
- **uikit:** permissions, URL sync, multipart, preview, lang auto-derive ([738e838](https://github.com/lotrekagency/mapo-new/commit/738e8388b35b2590ab0b8f7ec68b9f3b3b48c5be))
- **uikit:** register MapoList and MapoDetail components in module ([98a29fa](https://github.com/lotrekagency/mapo-new/commit/98a29fa60e8336a898ad4940e98c29d4fa7e4740))
- **uikit:** say "No results" when a search or a filter finds nothing ([d7f6ffa](https://github.com/lotrekagency/mapo-new/commit/d7f6ffa9b2f997e517d8b9598a5e6b1f55e5eaec))
- **uikit:** share the model's name, permission model and the schema reader in the detail context ([b42729c](https://github.com/lotrekagency/mapo-new/commit/b42729cb949759c458d5ad87b1d64fc06f9659a0))
- **uikit:** show fields of related objects in list columns ([3c4a419](https://github.com/lotrekagency/mapo-new/commit/3c4a4196700a00f1adcf7bb5331e45cbac94af98))
- **uikit:** split sidebar danger zone into side-danger slot ([ee9aa57](https://github.com/lotrekagency/mapo-new/commit/ee9aa57e1fad8fa4e7accb022b97dfb0b67709e3))
- **uikit:** support sidebar route ordering ([551fc40](https://github.com/lotrekagency/mapo-new/commit/551fc4001d4d2c3e589af30346e6c87714313edb))
- **uikit:** update global CSS for form engine ([9e0bcd1](https://github.com/lotrekagency/mapo-new/commit/9e0bcd16f3acaf328b4a812bec9645ee168430ce))
- **uikit:** update MapoDetail and MapoRootComponents ([9a63a7f](https://github.com/lotrekagency/mapo-new/commit/9a63a7f3aad17e4e9447ff4e9b01e1138a37e028))
- **uikit:** update UIKit components ([f23a3b4](https://github.com/lotrekagency/mapo-new/commit/f23a3b4d967ef34dfec8bfe437825853c5cf1b57))
- **uikit:** whole-row drag with visual feedback and v1 filter contract ([592c13a](https://github.com/lotrekagency/mapo-new/commit/592c13a6ea0733754892983039a74e0185459fff))
- **utils:** read DRF metadata and OpenAPI documents as JSON Schema ([a032d3c](https://github.com/lotrekagency/mapo-new/commit/a032d3cfff9b1a77d02b8d41d8fff547db90dc17))

### BREAKING CHANGES

- this is a completely rewritten version of mapo

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-experimental.1
- **@mapomodule/i18n:** upgraded to 2.0.0-experimental.1
- **@mapomodule/store:** upgraded to 2.0.0-experimental.1
- **@mapomodule/utils:** upgraded to 2.0.0-experimental.1
- **@mapomodule/core:** upgraded to 2.0.0-experimental.1

# @mapomodule/uikit [2.0.0-beta.17](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.16...@mapomodule/uikit@2.0.0-beta.17) (2026-11-09)

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.14

# @mapomodule/uikit [2.0.0-beta.16](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.15...@mapomodule/uikit@2.0.0-beta.16) (2026-10-29)

### Bug Fixes

- **form:** prevent duplicate errors and show field labels ([59c492b](https://github.com/lotrekagency/mapo-new/commit/59c492bc5c0a9894abacd993808ff732506e1715))
- **uikit:** gate bulk delete with model permissions ([d5cdf30](https://github.com/lotrekagency/mapo-new/commit/d5cdf30925cdbe91d10909c7fcedf6bef6ac367f))
- **uikit:** remove evicted toasts from snack store ([4e0379b](https://github.com/lotrekagency/mapo-new/commit/4e0379b380de14bd235ba78ef339b76310f7785a))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.13
- **@mapomodule/i18n:** upgraded to 2.0.0-beta.5
- **@mapomodule/core:** upgraded to 2.0.0-beta.12

# @mapomodule/uikit [2.0.0-beta.15](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.14...@mapomodule/uikit@2.0.0-beta.15) (2026-10-27)

### Features

- **uikit:** support sidebar route ordering ([551fc40](https://github.com/lotrekagency/mapo-new/commit/551fc4001d4d2c3e589af30346e6c87714313edb))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.12
- **@mapomodule/i18n:** upgraded to 2.0.0-beta.4
- **@mapomodule/utils:** upgraded to 2.0.0-beta.7
- **@mapomodule/core:** upgraded to 2.0.0-beta.11

# @mapomodule/uikit [2.0.0-beta.14](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.13...@mapomodule/uikit@2.0.0-beta.14) (2026-10-27)

### Bug Fixes

- **i18n:** require @nuxtjs/i18n 10.6, which resolves the generated vue-i18n config in dev ([5545bcc](https://github.com/lotrekagency/mapo-new/commit/5545bccf4986373e5ee470e72aa65893561ab9b9))
- **uikit:** drop pending list URL writes when the list unmounts ([0677e73](https://github.com/lotrekagency/mapo-new/commit/0677e737670c99d7ceb5b8b8491de1658053b5e1))
- **uikit:** keep the detail actions busy until the page has gone back ([ad22c9d](https://github.com/lotrekagency/mapo-new/commit/ad22c9d43e861334c059b3228aa06a9d90558fc2))
- **uikit:** label the metadata fields of a file waiting for upload ([efd673e](https://github.com/lotrekagency/mapo-new/commit/efd673e1ec38874db79ccdd120ced2eb1233520c))
- **uikit:** make the list pager change page and keep the page from the URL ([240f36c](https://github.com/lotrekagency/mapo-new/commit/240f36c642bf3805cb8d856d116f378cc4e6c323))
- **uikit:** name the icon-only row buttons ([180301b](https://github.com/lotrekagency/mapo-new/commit/180301b3988316bf31a212845df477e438d30175))
- **uikit:** open the confirm dialog above the overlay that asks for it ([1b0317a](https://github.com/lotrekagency/mapo-new/commit/1b0317a35ddfd3010356115106e46222f5427e26))
- **uikit:** show the language select only above langThreshold, with one chevron ([4eff7ae](https://github.com/lotrekagency/mapo-new/commit/4eff7ae561f815558a93c3e8b959f505a267b70b))
- **uikit:** show the pointer cursor on enabled buttons ([294591a](https://github.com/lotrekagency/mapo-new/commit/294591a20e68ee506038e9957d8b3b1165ecec0d))
- **uikit:** sort lists from the column headers ([e4e84aa](https://github.com/lotrekagency/mapo-new/commit/e4e84aa701b52725f21c3d9c335b8852facb1805))

### Features

- **uikit:** add an "all rows" page size to MapoList ([2924396](https://github.com/lotrekagency/mapo-new/commit/29243964e57ba5e88e315c7186693eda24acae58))
- **uikit:** say "No results" when a search or a filter finds nothing ([d7f6ffa](https://github.com/lotrekagency/mapo-new/commit/d7f6ffa9b2f997e517d8b9598a5e6b1f55e5eaec))
- **uikit:** show fields of related objects in list columns ([3c4a419](https://github.com/lotrekagency/mapo-new/commit/3c4a4196700a00f1adcf7bb5331e45cbac94af98))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.11
- **@mapomodule/i18n:** upgraded to 2.0.0-beta.3
- **@mapomodule/utils:** upgraded to 2.0.0-beta.6
- **@mapomodule/core:** upgraded to 2.0.0-beta.10

# @mapomodule/uikit [2.0.0-beta.13](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.12...@mapomodule/uikit@2.0.0-beta.13) (2026-09-02)

### Bug Fixes

- get media manager languages from media endpoint OPTIONS ([00eedab](https://github.com/lotrekagency/mapo-new/commit/00eedabcebf416f62cc5a638cc61e2330c358061))

# @mapomodule/uikit [2.0.0-beta.12](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.11...@mapomodule/uikit@2.0.0-beta.12) (2026-09-01)

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.10
- **@mapomodule/store:** upgraded to 2.0.0-beta.6
- **@mapomodule/utils:** upgraded to 2.0.0-beta.5
- **@mapomodule/core:** upgraded to 2.0.0-beta.9

# @mapomodule/uikit [2.0.0-beta.11](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.10...@mapomodule/uikit@2.0.0-beta.11) (2026-09-01)

### Features

- added an experimental flat to produce the form directly from openapi schema in option call ([07fd8ca](https://github.com/lotrekagency/mapo-new/commit/07fd8cafdcda450c5c2c35cbccb0370de9801b0e))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.9
- **@mapomodule/utils:** upgraded to 2.0.0-beta.4
- **@mapomodule/core:** upgraded to 2.0.0-beta.8

# @mapomodule/uikit [2.0.0-beta.10](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.9...@mapomodule/uikit@2.0.0-beta.10) (2026-08-27)

### Bug Fixes

- **release:** build packages from semantic-release prepare, not prepack ([e7f4327](https://github.com/lotrekagency/mapo-new/commit/e7f4327027ac4b4f1f430dfc35fb4669a7703c13))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.8
- **@mapomodule/i18n:** upgraded to 2.0.0-beta.2
- **@mapomodule/store:** upgraded to 2.0.0-beta.5
- **@mapomodule/core:** upgraded to 2.0.0-beta.7

# @mapomodule/uikit [2.0.0-beta.9](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.8...@mapomodule/uikit@2.0.0-beta.9) (2026-08-27)

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.7
- **@mapomodule/i18n:** upgraded to 2.0.0-beta.1

# @mapomodule/uikit [2.0.0-beta.8](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.7...@mapomodule/uikit@2.0.0-beta.8) (2026-08-27)

### Bug Fixes

- **mediamanager:** merge into $mapoMediaAdapter instead of re-providing it ([c9e72d6](https://github.com/lotrekagency/mapo-new/commit/c9e72d6c454028b9ec18008350f2aa82c0b7fb9f))
- **uikit,form,utils:** resolve the router through Nuxt, not vue-router ([bf4aeb3](https://github.com/lotrekagency/mapo-new/commit/bf4aeb3d6fa4edad7b761cdb5f354152f74f603f))
- **uikit:** prevent duplicate $mapoMediaAdapter provide ([7a25f33](https://github.com/lotrekagency/mapo-new/commit/7a25f334f19a6ca97dff2d74b8b24b9b1acfe70d))

### Features

- **uikit:** add Menu Manager ([89e8410](https://github.com/lotrekagency/mapo-new/commit/89e8410ae81cce84f1a007b03128aec90b5ebe23))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.6
- **@mapomodule/utils:** upgraded to 2.0.0-beta.3
- **@mapomodule/core:** upgraded to 2.0.0-beta.6

# @mapomodule/uikit [2.0.0-beta.7](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.6...@mapomodule/uikit@2.0.0-beta.7) (2026-07-28)

### Bug Fixes

- **media:** update upload URL handling to include CSRF token support ([71cd976](https://github.com/lotrekagency/mapo-new/commit/71cd976bfb8e6cd3ae3f5eea848b6a8aaa75ea95))
- **pagination:** rename page-size prop to items-per-page for clarity ([f9e2ffe](https://github.com/lotrekagency/mapo-new/commit/f9e2ffe51ad4d3c1f666b31c5ba29fdcf046f1f9))

# @mapomodule/uikit [2.0.0-beta.6](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.5...@mapomodule/uikit@2.0.0-beta.6) (2026-07-28)

### Bug Fixes

- **media:** unify upload request format using multipart policy ([e745941](https://github.com/lotrekagency/mapo-new/commit/e745941a5a6475bcfd8e6b3e2cca71c1c0146c4a))

# @mapomodule/uikit [2.0.0-beta.5](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.4...@mapomodule/uikit@2.0.0-beta.5) (2026-07-23)

### Bug Fixes

- **uikit:** harden media drag reorder and checkbox handler types ([7463754](https://github.com/lotrekagency/mapo-new/commit/74637545bdd9f9dcda19685fab96310855e7c8b4))
- **uikit:** use UFieldGroup for the media editor language switch ([624abb0](https://github.com/lotrekagency/mapo-new/commit/624abb0bfd557e49a61ac8588fa46c597401635a))

### Features

- **uikit:** add Media Manager ([42c894d](https://github.com/lotrekagency/mapo-new/commit/42c894dbe0c9533db58c369624bfe808dffb07dc))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.5
- **@mapomodule/utils:** upgraded to 2.0.0-beta.2
- **@mapomodule/core:** upgraded to 2.0.0-beta.5

# @mapomodule/uikit [2.0.0-beta.4](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.3...@mapomodule/uikit@2.0.0-beta.4) (2026-07-16)

### Bug Fixes

- enable SSR transpilation and auto-import for Nuxt modules ([fe7da33](https://github.com/lotrekagency/mapo-new/commit/fe7da33e7795ca142dc13f791c8cd23f5c638490))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.4
- **@mapomodule/store:** upgraded to 2.0.0-beta.4
- **@mapomodule/core:** upgraded to 2.0.0-beta.4

# @mapomodule/uikit [2.0.0-beta.3](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.2...@mapomodule/uikit@2.0.0-beta.3) (2026-07-16)

### Bug Fixes

- update dependencies and improve module resolution for Pinia and TailwindCSS ([2c18c13](https://github.com/lotrekagency/mapo-new/commit/2c18c13161faf0c9986a2fe896cbe0ad3843461b))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.3
- **@mapomodule/store:** upgraded to 2.0.0-beta.3
- **@mapomodule/core:** upgraded to 2.0.0-beta.3

# @mapomodule/uikit [2.0.0-beta.2](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@2.0.0-beta.1...@mapomodule/uikit@2.0.0-beta.2) (2026-07-16)

### Bug Fixes

- update package.json scripts to use prepack and switch dependencies to workspace ([c7d3abc](https://github.com/lotrekagency/mapo-new/commit/c7d3abc3eca338e50d1af8f93a4a59065a548a8b))

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.2
- **@mapomodule/store:** upgraded to 2.0.0-beta.2
- **@mapomodule/core:** upgraded to 2.0.0-beta.2

# @mapomodule/uikit [2.0.0-beta.1](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/uikit@1.0.0...@mapomodule/uikit@2.0.0-beta.1) (2026-07-07)

- feat(release)!: prepare for first 2.0.0.beta release \ BREAKING CHANGE: this is a completely rewritten version of mapo ([d906c8d](https://github.com/lotrekagency/mapo-new/commit/d906c8da8675bef2505ead5f744fd72fbf5acab2))

### Bug Fixes

- **build:** add build.config.ts, fix core module exports, update articles demo and migration guide ([84641fc](https://github.com/lotrekagency/mapo-new/commit/84641fc7026d19a0549fc8e6bd56ec580a2f2142))
- **lint:** add ts-expect-error descriptions, import computed, disable page-level rules ([8022549](https://github.com/lotrekagency/mapo-new/commit/8022549a14d3863ac13e182e5c1febb6e5a9d75d))
- **list:** fix stray syntax error; wire ActionDescriptor.dangerous to confirm and apply button ([12bbb86](https://github.com/lotrekagency/mapo-new/commit/12bbb86dc3ea703873e4fe8ff5c7177e4508aba5))
- **MapoList:** correct import path for FieldDescriptor and FieldRegistry types ([ceb90ba](https://github.com/lotrekagency/mapo-new/commit/ceb90ba55e341207164f1ca2abf139dcf7fad3aa))
- **typecheck:** resolve TS errors in core middleware, uikit module, and utils tsconfig ([7c51dcb](https://github.com/lotrekagency/mapo-new/commit/7c51dcba0065f90e7fee2fc9c21d8890e5ae3325))
- **uikit:** fix MapoList filters/sorting and endpoint query params ([ed7ce58](https://github.com/lotrekagency/mapo-new/commit/ed7ce581d95274c40a77280c1e4fd78b5f493233))
- **uikit:** relax generic constraint to T extends object; add atKey helper ([5e99416](https://github.com/lotrekagency/mapo-new/commit/5e9941636c97ec4f38c9115c2d3b690abf33008c))
- **uikit:** tighten runtime typings and remove fragile #imports usage ([d4eab6e](https://github.com/lotrekagency/mapo-new/commit/d4eab6e8e5b411ac4ba7320b3f44b663018498d9)), closes [#imports](https://github.com/lotrekagency/mapo-new/issues/imports)

### Features

- **draft:** implement draft persistence for forms ([3e7c8b5](https://github.com/lotrekagency/mapo-new/commit/3e7c8b5d0491e05d9fd8ed7e9d13da87d0c68657))
- enhance form components with TypeScript improvements and formatting adjustments ([62b65dc](https://github.com/lotrekagency/mapo-new/commit/62b65dc43d9e89184119024e0f8df52093f04925))
- **exports:** add ./types subpath to all packages and create mapomodule aggregator ([a59be8a](https://github.com/lotrekagency/mapo-new/commit/a59be8aebc13b785936e862c59080b6caad99271))
- **form:** add field.before/after and group.before/after granular slots ([ebce314](https://github.com/lotrekagency/mapo-new/commit/ebce31452fb4ec8c6b4963beb67e78844a85104c))
- **form:** enhance form components with draft persistence and validation registration ([e25e4ce](https://github.com/lotrekagency/mapo-new/commit/e25e4cea21f3332d9c1215215069a812489e8be2))
- **form:** enhance language support and improve slot handling in form components ([130c26c](https://github.com/lotrekagency/mapo-new/commit/130c26cc924a8922750abde52baab147398ec4d1))
- **form:** improve form components with enhanced comments, refactoring, and draft handling ([23c62ad](https://github.com/lotrekagency/mapo-new/commit/23c62ad9684bd61275925040db6123b9a1c47bb7))
- **form:** update language switch component to include dropdown ([d35283b](https://github.com/lotrekagency/mapo-new/commit/d35283b53d754c421ba817e834e4127305a322e1))
- **form:** update README and package.json ([3a72f1c](https://github.com/lotrekagency/mapo-new/commit/3a72f1cfd664facda78721339a29781966ac63fc))
- **list:** narrow cell slot types via mapped type; add permissionModel prop ([9e8c65d](https://github.com/lotrekagency/mapo-new/commit/9e8c65d1a93addda945d82215058f38daf08a705))
- **MapoDetail:** update confirmation dialog methods for delete and unsaved changes ([5816317](https://github.com/lotrekagency/mapo-new/commit/58163178ee09087030ebe3ee2fb4b2db91be10d0))
- **module:** update module installation to resolve path dynamically ([3822ead](https://github.com/lotrekagency/mapo-new/commit/3822eadb88eea26007e9342d65621db839864d2a))
- **ui:** improve code formatting and readability across multiple components ([bac3d48](https://github.com/lotrekagency/mapo-new/commit/bac3d487be1c3a8a687c9ba533c2a51bff6a1dee))
- **uikit:** add langThreshold prop and select menu fallback to MapoDetailLangSwitch ([8ca39f2](https://github.com/lotrekagency/mapo-new/commit/8ca39f2516e628e612679027ebef616881d99434))
- **uikit:** add list types ([ebd318b](https://github.com/lotrekagency/mapo-new/commit/ebd318b9bd5fa6b9b44d0d6c73ac5de171241981))
- **uikit:** add MapoDetail and MapoDetailLangSwitch ([8f63900](https://github.com/lotrekagency/mapo-new/commit/8f639001ec7470b9bcdee76b6562106e6064c4cd))
- **uikit:** add MapoList component system ([33b0687](https://github.com/lotrekagency/mapo-new/commit/33b06871bcc37b38658673190cfe00edbbf85f18))
- **uikit:** add Nuxt module with component registration, layouts, and MapoOverride hook ([24be1cc](https://github.com/lotrekagency/mapo-new/commit/24be1cc976ff0c2f3fb7863fe62181a57d1ab7ae))
- **uikit:** add shell components, layouts, login page, and base CSS ([355955c](https://github.com/lotrekagency/mapo-new/commit/355955c9dd88eb40b0dc7774a51cf9392c415819))
- **uikit:** add slots to MapoLogin and MapoSidebar shell components ([e420712](https://github.com/lotrekagency/mapo-new/commit/e420712ad3af133c32752750511143552f4325c4))
- **uikit:** forward tab slots in MapoDetail; fix confirm/snack API ([8b48575](https://github.com/lotrekagency/mapo-new/commit/8b48575c0762ba36169ea90261f24ff2ccaf498e))
- **uikit:** implement offline and hybrid modes in MapoList components ([2f8e1e2](https://github.com/lotrekagency/mapo-new/commit/2f8e1e21448961f53cacbc4b821106f5220002d7))
- **uikit:** make ListColumn generic and improve cell slot typing ([3b30d96](https://github.com/lotrekagency/mapo-new/commit/3b30d9691e16f02e0011cdb7fc719e3f2ee1a8c8))
- **uikit:** make MapoList pagination configurable ([a17ae89](https://github.com/lotrekagency/mapo-new/commit/a17ae8973e21e4c8a61abb6c26f4f8889272dddc))
- **uikit:** permissions, URL sync, multipart, preview, lang auto-derive ([738e838](https://github.com/lotrekagency/mapo-new/commit/738e8388b35b2590ab0b8f7ec68b9f3b3b48c5be))
- **uikit:** register MapoList and MapoDetail components in module ([98a29fa](https://github.com/lotrekagency/mapo-new/commit/98a29fa60e8336a898ad4940e98c29d4fa7e4740))
- **uikit:** split sidebar danger zone into side-danger slot ([ee9aa57](https://github.com/lotrekagency/mapo-new/commit/ee9aa57e1fad8fa4e7accb022b97dfb0b67709e3))
- **uikit:** update global CSS for form engine ([9e0bcd1](https://github.com/lotrekagency/mapo-new/commit/9e0bcd16f3acaf328b4a812bec9645ee168430ce))
- **uikit:** update MapoDetail and MapoRootComponents ([9a63a7f](https://github.com/lotrekagency/mapo-new/commit/9a63a7f3aad17e4e9447ff4e9b01e1138a37e028))
- **uikit:** update UIKit components ([f23a3b4](https://github.com/lotrekagency/mapo-new/commit/f23a3b4d967ef34dfec8bfe437825853c5cf1b57))
- **uikit:** whole-row drag with visual feedback and v1 filter contract ([592c13a](https://github.com/lotrekagency/mapo-new/commit/592c13a6ea0733754892983039a74e0185459fff))

### BREAKING CHANGES

- this is a completely rewritten version of mapo

### Dependencies

- **@mapomodule/form:** upgraded to 2.0.0-beta.1
- **@mapomodule/store:** upgraded to 2.0.0-beta.1
- **@mapomodule/utils:** upgraded to 2.0.0-beta.1
- **@mapomodule/core:** upgraded to 2.0.0-beta.1
