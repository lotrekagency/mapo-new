# @mapomodule/form [2.0.0-experimental.3](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-experimental.2...@mapomodule/form@2.0.0-experimental.3) (2026-12-14)

### Bug Fixes

- **form:** honour groups.expanded when a group gets no initialExpanded ([1889553](https://github.com/lotrekagency/mapo-new/commit/18895532b4ba6989923862391beb02b5269817f9))
- **form:** keep focus mode edits and show menus above full-screen layers ([73b8527](https://github.com/lotrekagency/mapo-new/commit/73b8527f5cddd3bc0fc4a7369c38eca6331d6a64))
- **form:** leave no empty cell in a repeater item for hidden fields ([14d178f](https://github.com/lotrekagency/mapo-new/commit/14d178ff24464fb173e3ac0d6f78b697e9e76611))
- **form:** leave no empty cell, group or sub-tab for hidden fields ([bb58ab5](https://github.com/lotrekagency/mapo-new/commit/bb58ab5f6241816a73fd0b2ff989deaaf596a551))
- **form:** show focus mode errors and keep quick repeater changes ([bf64b5b](https://github.com/lotrekagency/mapo-new/commit/bf64b5b34e6c21756cf8db2df5a1584a8ac6b018))
- **form:** store an emptied number field as null ([92c010e](https://github.com/lotrekagency/mapo-new/commit/92c010e78b203342466ac0ea97d4c70e4bef2ffa))

### Features

- **form:** add an HTML source view and custom toolbar buttons to the editor field ([cdb113c](https://github.com/lotrekagency/mapo-new/commit/cdb113cb14b5b48c6d1e737c8608ff8a5ae1325c))
- **form:** show the editor's HTML source view by default, with an app-wide option ([a6da853](https://github.com/lotrekagency/mapo-new/commit/a6da853303553724b8aaa18affdad53930049001))
- **form:** style the editor's content and add link and text alignment buttons ([9902433](https://github.com/lotrekagency/mapo-new/commit/9902433e4ed5d4544bbce0156d27d86bc844c69e))

### Dependencies

- **@mapomodule/i18n:** upgraded to 2.0.0-experimental.3

# @mapomodule/form [2.0.0-experimental.2](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-experimental.1...@mapomodule/form@2.0.0-experimental.2) (2026-11-13)

### Dependencies

- **@mapomodule/i18n:** upgraded to 2.0.0-experimental.2

# @mapomodule/form [2.0.0-experimental.1](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@1.0.0...@mapomodule/form@2.0.0-experimental.1) (2026-11-12)

- feat(release)!: prepare for first 2.0.0.beta release \ BREAKING CHANGE: this is a completely rewritten version of mapo ([d906c8d](https://github.com/lotrekagency/mapo-new/commit/d906c8da8675bef2505ead5f744fd72fbf5acab2))

### Bug Fixes

- **build:** add build.config.ts, fix core module exports, update articles demo and migration guide ([84641fc](https://github.com/lotrekagency/mapo-new/commit/84641fc7026d19a0549fc8e6bd56ec580a2f2142))
- enable SSR transpilation and auto-import for Nuxt modules ([fe7da33](https://github.com/lotrekagency/mapo-new/commit/fe7da33e7795ca142dc13f791c8cd23f5c638490))
- fix translatable field derived from auto-form capability ([b196664](https://github.com/lotrekagency/mapo-new/commit/b1966644b8c0ac14704a66427e19c66b509f9b9c))
- **form:** expose model and currentLang in field.\* slot bindings ([9d3f2b9](https://github.com/lotrekagency/mapo-new/commit/9d3f2b9f79d5ea96ae5fd9add2cff189e954fed4))
- **form:** give the editor and the media pickers a surface of their own ([0207a46](https://github.com/lotrekagency/mapo-new/commit/0207a46a4de628b4419e44838618eb36a634c8a0))
- **form:** keep field components across descriptor changes ([1c83726](https://github.com/lotrekagency/mapo-new/commit/1c83726c143019606d7abf3dacb4428f88f24649))
- **form:** keep only plain data in drafts, and no noDraft field at any path ([3e9579c](https://github.com/lotrekagency/mapo-new/commit/3e9579c2ab776c592f487b03dcd3011b7e8521f4))
- **form:** keep the editor a single-root component, so it fills its column ([7050443](https://github.com/lotrekagency/mapo-new/commit/705044325564020cad601530c7a28d0df02c664a))
- **form:** keep the focus on the field after a mark's action, and the editor's value when read-only ([d0e1ad2](https://github.com/lotrekagency/mapo-new/commit/d0e1ad267a6efb22c1add824f1ebc696a9bce5cc))
- **form:** name the tab of fields without a tab, and hide tabs with nothing to show ([b7be712](https://github.com/lotrekagency/mapo-new/commit/b7be712867dc0e4305a7e504444387ba61fd3167))
- **form:** normalize FksField endpoint and use $mapoFetch over raw $fetch ([7dcbbe3](https://github.com/lotrekagency/mapo-new/commit/7dcbbe3fba314661522d51d0966f59660ce85992))
- **form:** preserve repeater item UID on update to prevent dropdown remount ([5ab5890](https://github.com/lotrekagency/mapo-new/commit/5ab5890663e5f9042b27284e679bbb1c2ab3578c))
- **form:** prevent duplicate errors and show field labels ([59c492b](https://github.com/lotrekagency/mapo-new/commit/59c492bc5c0a9894abacd993808ff732506e1715))
- **form:** sfc typing for generics, ambient shims and field types ([d11fe3c](https://github.com/lotrekagency/mapo-new/commit/d11fe3c7892e0de45ea2aaa8f9930a4702bb3c80))
- **i18n:** require @nuxtjs/i18n 10.6, which resolves the generated vue-i18n config in dev ([5545bcc](https://github.com/lotrekagency/mapo-new/commit/5545bccf4986373e5ee470e72aa65893561ab9b9))
- **release:** build packages from semantic-release prepare, not prepack ([e7f4327](https://github.com/lotrekagency/mapo-new/commit/e7f4327027ac4b4f1f430dfc35fb4669a7703c13))
- **tabs:** allow tab bars to wrap onto additional lines when overflowing ([54b8ee7](https://github.com/lotrekagency/mapo-new/commit/54b8ee7adccbc1721e532e61218c6d078ea36ba9))
- **uikit,form,utils:** resolve the router through Nuxt, not vue-router ([bf4aeb3](https://github.com/lotrekagency/mapo-new/commit/bf4aeb3d6fa4edad7b761cdb5f354152f74f603f))
- update package.json scripts to use prepack and switch dependencies to workspace ([c7d3abc](https://github.com/lotrekagency/mapo-new/commit/c7d3abc3eca338e50d1af8f93a4a59065a548a8b))

### Features

- added an experimental flat to produce the form directly from openapi schema in option call ([07fd8ca](https://github.com/lotrekagency/mapo-new/commit/07fd8cafdcda450c5c2c35cbccb0370de9801b0e))
- **core:** update crud with new useMapoFetch and enhance article form ([b0b4c40](https://github.com/lotrekagency/mapo-new/commit/b0b4c40d5fc19ed0fd8a9d3a4f8a54fae80633f6))
- **draft:** implement draft persistence for forms ([3e7c8b5](https://github.com/lotrekagency/mapo-new/commit/3e7c8b5d0491e05d9fd8ed7e9d13da87d0c68657))
- enhance form components with TypeScript improvements and formatting adjustments ([62b65dc](https://github.com/lotrekagency/mapo-new/commit/62b65dc43d9e89184119024e0f8df52093f04925))
- enhance MapoRepeater with template support and block picker ([0c0c4af](https://github.com/lotrekagency/mapo-new/commit/0c0c4af06e88fc38ea30aa66d45d9951eec87f64))
- enhance repeater components with identity-based selection and improved UX ([203564e](https://github.com/lotrekagency/mapo-new/commit/203564e2ad6ce8088822cfbd0f7b86636f8cc17d))
- **example-e2e:** add e2e example application ([a93a152](https://github.com/lotrekagency/mapo-new/commit/a93a15234247458f62b2375deafc9a17697844e7))
- **form:** add core composables ([4a80b09](https://github.com/lotrekagency/mapo-new/commit/4a80b095c3267f16eeb30a20873202a28f6cb5a3))
- **form:** add core form components ([13dcf2d](https://github.com/lotrekagency/mapo-new/commit/13dcf2d02799007826594fe4a78d34e4e4c970c6))
- **form:** add devtools integration ([f031cc8](https://github.com/lotrekagency/mapo-new/commit/f031cc8bb8a43f1aa36f7cdc9e44ce20bce4500b))
- **form:** add extended field components ([66165aa](https://github.com/lotrekagency/mapo-new/commit/66165aa41f33604e24b1e7ebc32196f94a550fe9))
- **form:** add field.before/after and group.before/after granular slots ([ebce314](https://github.com/lotrekagency/mapo-new/commit/ebce31452fb4ec8c6b4963beb67e78844a85104c))
- **form:** add flattenFieldGroups utility for hierarchical field authoring ([1bf702f](https://github.com/lotrekagency/mapo-new/commit/1bf702fd19390f89f857f64a455dd6fb495f8942))
- **form:** add form registry and plugin ([24befb0](https://github.com/lotrekagency/mapo-new/commit/24befb020bf777b14711e66c54a38d4b802e858f))
- **form:** add form types ([0defaba](https://github.com/lotrekagency/mapo-new/commit/0defabaecac5287b4ef7821d649fcc44b9c5228f))
- **form:** add image insertion to WYG editor via media manager ([08a39fe](https://github.com/lotrekagency/mapo-new/commit/08a39fea5459da8eceed98b61aa2ac4965a3348d))
- **form:** add MapoFormFlatSection and enhance form components ([9b30bbf](https://github.com/lotrekagency/mapo-new/commit/9b30bbf1b2c49a9aa59e4ca744d2ffe8f9a2c05e))
- **form:** add media field descriptor types ([49f87c8](https://github.com/lotrekagency/mapo-new/commit/49f87c80f2d077cceb3ca342186930c188d2536e))
- **form:** add NUI base field adapters ([cad4492](https://github.com/lotrekagency/mapo-new/commit/cad44921836f590ca5c72999b045fd471db124af))
- **form:** add Nuxt module definition ([e5706a5](https://github.com/lotrekagency/mapo-new/commit/e5706a51973f52b30b7a2d670514ac9f784265b3))
- **form:** add tab-level slots to MapoFormTabs ([5d9f560](https://github.com/lotrekagency/mapo-new/commit/5d9f560fe31b9791a58abe7ce35eb4f8fc7a7e26))
- **form:** adopt AnyFieldDescriptor and improve form typing/docs ([cf1ae4a](https://github.com/lotrekagency/mapo-new/commit/cf1ae4a0b41167de5075d28674841cae0361ad26))
- **form:** annotate fields from outside their descriptors ([da2e78e](https://github.com/lotrekagency/mapo-new/commit/da2e78e68464893bbe02cf84b26a52bb492eff30))
- **form:** bring a field into view from the path of its value ([07f9a93](https://github.com/lotrekagency/mapo-new/commit/07f9a932524bc409ea552d3c3673f07b560a2a92))
- **form:** describe a form as JSON Schema ([121e6f6](https://github.com/lotrekagency/mapo-new/commit/121e6f6ab6c0208490071944d18da125fc5b7dab))
- **form:** enhance draft functionality with snack notifications and improved state tracking ([dac45d5](https://github.com/lotrekagency/mapo-new/commit/dac45d52d14c9b92eac7c0f62abb7da8be405e05))
- **form:** enhance draft persistence with user-specific keys and localStorage cleanup ([420c294](https://github.com/lotrekagency/mapo-new/commit/420c29407e353738a9f4de264e8a3c0fe2930f11))
- **form:** enhance form components with draft persistence and validation registration ([e25e4ce](https://github.com/lotrekagency/mapo-new/commit/e25e4cea21f3332d9c1215215069a812489e8be2))
- **form:** enhance form components, composables and registry ([af0d178](https://github.com/lotrekagency/mapo-new/commit/af0d1782afdcb87e30298ef0a560bcb863db9ae3))
- **form:** enhance language support and improve slot handling in form components ([130c26c](https://github.com/lotrekagency/mapo-new/commit/130c26cc924a8922750abde52baab147398ec4d1))
- **form:** fit repeater preview images with contain and add imageFit ([cede73d](https://github.com/lotrekagency/mapo-new/commit/cede73d600e55008df74395505e0a4c1a4c468a7))
- **form:** improve form components with enhanced comments, refactoring, and draft handling ([23c62ad](https://github.com/lotrekagency/mapo-new/commit/23c62ad9684bd61275925040db6123b9a1c47bb7))
- **form:** initialize form package ([ed9ab86](https://github.com/lotrekagency/mapo-new/commit/ed9ab8698d5bd1a35ab466118863474cbbd68859))
- **form:** repeater items reuse useMapoForm; add notifyErrors option ([eed1be9](https://github.com/lotrekagency/mapo-new/commit/eed1be98118f2ae6bd8f8fda1be1dc3e8f3923fc))
- **form:** support nested tabs (tab array/slash) and subtabs inside groups ([400e4c6](https://github.com/lotrekagency/mapo-new/commit/400e4c63d0ed76bf82841be4c79b9c5a14b14f33))
- **form:** update README and package.json ([3a72f1c](https://github.com/lotrekagency/mapo-new/commit/3a72f1cfd664facda78721339a29781966ac63fc))
- **utils:** read DRF metadata and OpenAPI documents as JSON Schema ([a032d3c](https://github.com/lotrekagency/mapo-new/commit/a032d3cfff9b1a77d02b8d41d8fff547db90dc17))

### BREAKING CHANGES

- this is a completely rewritten version of mapo

### Dependencies

- **@mapomodule/i18n:** upgraded to 2.0.0-experimental.1
- **@mapomodule/store:** upgraded to 2.0.0-experimental.1
- **@mapomodule/utils:** upgraded to 2.0.0-experimental.1

# @mapomodule/form [2.0.0-beta.14](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.13...@mapomodule/form@2.0.0-beta.14) (2026-11-09)

### Features

- **form:** fit repeater preview images with contain and add imageFit ([cede73d](https://github.com/lotrekagency/mapo-new/commit/cede73d600e55008df74395505e0a4c1a4c468a7))

# @mapomodule/form [2.0.0-beta.13](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.12...@mapomodule/form@2.0.0-beta.13) (2026-10-29)

### Bug Fixes

- **form:** prevent duplicate errors and show field labels ([59c492b](https://github.com/lotrekagency/mapo-new/commit/59c492bc5c0a9894abacd993808ff732506e1715))

### Dependencies

- **@mapomodule/i18n:** upgraded to 2.0.0-beta.5

# @mapomodule/form [2.0.0-beta.12](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.11...@mapomodule/form@2.0.0-beta.12) (2026-10-27)

### Bug Fixes

- **tabs:** allow tab bars to wrap onto additional lines when overflowing ([54b8ee7](https://github.com/lotrekagency/mapo-new/commit/54b8ee7adccbc1721e532e61218c6d078ea36ba9))

### Features

- enhance MapoRepeater with template support and block picker ([0c0c4af](https://github.com/lotrekagency/mapo-new/commit/0c0c4af06e88fc38ea30aa66d45d9951eec87f64))

### Dependencies

- **@mapomodule/i18n:** upgraded to 2.0.0-beta.4
- **@mapomodule/utils:** upgraded to 2.0.0-beta.7

# @mapomodule/form [2.0.0-beta.11](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.10...@mapomodule/form@2.0.0-beta.11) (2026-10-27)

### Bug Fixes

- **form:** give the editor and the media pickers a surface of their own ([0207a46](https://github.com/lotrekagency/mapo-new/commit/0207a46a4de628b4419e44838618eb36a634c8a0))
- **form:** keep the editor a single-root component, so it fills its column ([7050443](https://github.com/lotrekagency/mapo-new/commit/705044325564020cad601530c7a28d0df02c664a))
- **form:** name the tab of fields without a tab, and hide tabs with nothing to show ([b7be712](https://github.com/lotrekagency/mapo-new/commit/b7be712867dc0e4305a7e504444387ba61fd3167))
- **i18n:** require @nuxtjs/i18n 10.6, which resolves the generated vue-i18n config in dev ([5545bcc](https://github.com/lotrekagency/mapo-new/commit/5545bccf4986373e5ee470e72aa65893561ab9b9))

### Dependencies

- **@mapomodule/i18n:** upgraded to 2.0.0-beta.3
- **@mapomodule/utils:** upgraded to 2.0.0-beta.6

# @mapomodule/form [2.0.0-beta.10](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.9...@mapomodule/form@2.0.0-beta.10) (2026-09-01)

### Bug Fixes

- fix translatable field derived from auto-form capability ([b196664](https://github.com/lotrekagency/mapo-new/commit/b1966644b8c0ac14704a66427e19c66b509f9b9c))

### Dependencies

- **@mapomodule/store:** upgraded to 2.0.0-beta.6
- **@mapomodule/utils:** upgraded to 2.0.0-beta.5

# @mapomodule/form [2.0.0-beta.9](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.8...@mapomodule/form@2.0.0-beta.9) (2026-09-01)

### Features

- added an experimental flat to produce the form directly from openapi schema in option call ([07fd8ca](https://github.com/lotrekagency/mapo-new/commit/07fd8cafdcda450c5c2c35cbccb0370de9801b0e))

### Dependencies

- **@mapomodule/utils:** upgraded to 2.0.0-beta.4

# @mapomodule/form [2.0.0-beta.8](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.7...@mapomodule/form@2.0.0-beta.8) (2026-08-27)

### Bug Fixes

- **release:** build packages from semantic-release prepare, not prepack ([e7f4327](https://github.com/lotrekagency/mapo-new/commit/e7f4327027ac4b4f1f430dfc35fb4669a7703c13))

### Dependencies

- **@mapomodule/i18n:** upgraded to 2.0.0-beta.2
- **@mapomodule/store:** upgraded to 2.0.0-beta.5

# @mapomodule/form [2.0.0-beta.7](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.6...@mapomodule/form@2.0.0-beta.7) (2026-08-27)

### Dependencies

- **@mapomodule/i18n:** upgraded to 2.0.0-beta.1

# @mapomodule/form [2.0.0-beta.6](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.5...@mapomodule/form@2.0.0-beta.6) (2026-08-27)

### Bug Fixes

- **uikit,form,utils:** resolve the router through Nuxt, not vue-router ([bf4aeb3](https://github.com/lotrekagency/mapo-new/commit/bf4aeb3d6fa4edad7b761cdb5f354152f74f603f))

### Dependencies

- **@mapomodule/utils:** upgraded to 2.0.0-beta.3

# @mapomodule/form [2.0.0-beta.5](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.4...@mapomodule/form@2.0.0-beta.5) (2026-07-23)

### Features

- **form:** add image insertion to WYG editor via media manager ([08a39fe](https://github.com/lotrekagency/mapo-new/commit/08a39fea5459da8eceed98b61aa2ac4965a3348d))
- **form:** add media field descriptor types ([49f87c8](https://github.com/lotrekagency/mapo-new/commit/49f87c80f2d077cceb3ca342186930c188d2536e))

### Dependencies

- **@mapomodule/utils:** upgraded to 2.0.0-beta.2

# @mapomodule/form [2.0.0-beta.4](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.3...@mapomodule/form@2.0.0-beta.4) (2026-07-16)

### Bug Fixes

- enable SSR transpilation and auto-import for Nuxt modules ([fe7da33](https://github.com/lotrekagency/mapo-new/commit/fe7da33e7795ca142dc13f791c8cd23f5c638490))

### Dependencies

- **@mapomodule/store:** upgraded to 2.0.0-beta.4

# @mapomodule/form [2.0.0-beta.3](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.2...@mapomodule/form@2.0.0-beta.3) (2026-07-16)

### Dependencies

- **@mapomodule/store:** upgraded to 2.0.0-beta.3

# @mapomodule/form [2.0.0-beta.2](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@2.0.0-beta.1...@mapomodule/form@2.0.0-beta.2) (2026-07-16)

### Bug Fixes

- update package.json scripts to use prepack and switch dependencies to workspace ([c7d3abc](https://github.com/lotrekagency/mapo-new/commit/c7d3abc3eca338e50d1af8f93a4a59065a548a8b))

### Dependencies

- **@mapomodule/store:** upgraded to 2.0.0-beta.2

# @mapomodule/form [2.0.0-beta.1](https://github.com/lotrekagency/mapo-new/compare/@mapomodule/form@1.0.0...@mapomodule/form@2.0.0-beta.1) (2026-07-07)

- feat(release)!: prepare for first 2.0.0.beta release \ BREAKING CHANGE: this is a completely rewritten version of mapo ([d906c8d](https://github.com/lotrekagency/mapo-new/commit/d906c8da8675bef2505ead5f744fd72fbf5acab2))

### Bug Fixes

- **build:** add build.config.ts, fix core module exports, update articles demo and migration guide ([84641fc](https://github.com/lotrekagency/mapo-new/commit/84641fc7026d19a0549fc8e6bd56ec580a2f2142))
- **form:** expose model and currentLang in field.\* slot bindings ([9d3f2b9](https://github.com/lotrekagency/mapo-new/commit/9d3f2b9f79d5ea96ae5fd9add2cff189e954fed4))
- **form:** normalize FksField endpoint and use $mapoFetch over raw $fetch ([7dcbbe3](https://github.com/lotrekagency/mapo-new/commit/7dcbbe3fba314661522d51d0966f59660ce85992))
- **form:** preserve repeater item UID on update to prevent dropdown remount ([5ab5890](https://github.com/lotrekagency/mapo-new/commit/5ab5890663e5f9042b27284e679bbb1c2ab3578c))
- **form:** sfc typing for generics, ambient shims and field types ([d11fe3c](https://github.com/lotrekagency/mapo-new/commit/d11fe3c7892e0de45ea2aaa8f9930a4702bb3c80))

### Features

- **core:** update crud with new useMapoFetch and enhance article form ([b0b4c40](https://github.com/lotrekagency/mapo-new/commit/b0b4c40d5fc19ed0fd8a9d3a4f8a54fae80633f6))
- **draft:** implement draft persistence for forms ([3e7c8b5](https://github.com/lotrekagency/mapo-new/commit/3e7c8b5d0491e05d9fd8ed7e9d13da87d0c68657))
- enhance form components with TypeScript improvements and formatting adjustments ([62b65dc](https://github.com/lotrekagency/mapo-new/commit/62b65dc43d9e89184119024e0f8df52093f04925))
- enhance repeater components with identity-based selection and improved UX ([203564e](https://github.com/lotrekagency/mapo-new/commit/203564e2ad6ce8088822cfbd0f7b86636f8cc17d))
- **example-e2e:** add e2e example application ([a93a152](https://github.com/lotrekagency/mapo-new/commit/a93a15234247458f62b2375deafc9a17697844e7))
- **form:** add core composables ([4a80b09](https://github.com/lotrekagency/mapo-new/commit/4a80b095c3267f16eeb30a20873202a28f6cb5a3))
- **form:** add core form components ([13dcf2d](https://github.com/lotrekagency/mapo-new/commit/13dcf2d02799007826594fe4a78d34e4e4c970c6))
- **form:** add devtools integration ([f031cc8](https://github.com/lotrekagency/mapo-new/commit/f031cc8bb8a43f1aa36f7cdc9e44ce20bce4500b))
- **form:** add extended field components ([66165aa](https://github.com/lotrekagency/mapo-new/commit/66165aa41f33604e24b1e7ebc32196f94a550fe9))
- **form:** add field.before/after and group.before/after granular slots ([ebce314](https://github.com/lotrekagency/mapo-new/commit/ebce31452fb4ec8c6b4963beb67e78844a85104c))
- **form:** add flattenFieldGroups utility for hierarchical field authoring ([1bf702f](https://github.com/lotrekagency/mapo-new/commit/1bf702fd19390f89f857f64a455dd6fb495f8942))
- **form:** add form registry and plugin ([24befb0](https://github.com/lotrekagency/mapo-new/commit/24befb020bf777b14711e66c54a38d4b802e858f))
- **form:** add form types ([0defaba](https://github.com/lotrekagency/mapo-new/commit/0defabaecac5287b4ef7821d649fcc44b9c5228f))
- **form:** add MapoFormFlatSection and enhance form components ([9b30bbf](https://github.com/lotrekagency/mapo-new/commit/9b30bbf1b2c49a9aa59e4ca744d2ffe8f9a2c05e))
- **form:** add NUI base field adapters ([cad4492](https://github.com/lotrekagency/mapo-new/commit/cad44921836f590ca5c72999b045fd471db124af))
- **form:** add Nuxt module definition ([e5706a5](https://github.com/lotrekagency/mapo-new/commit/e5706a51973f52b30b7a2d670514ac9f784265b3))
- **form:** add tab-level slots to MapoFormTabs ([5d9f560](https://github.com/lotrekagency/mapo-new/commit/5d9f560fe31b9791a58abe7ce35eb4f8fc7a7e26))
- **form:** adopt AnyFieldDescriptor and improve form typing/docs ([cf1ae4a](https://github.com/lotrekagency/mapo-new/commit/cf1ae4a0b41167de5075d28674841cae0361ad26))
- **form:** enhance draft functionality with snack notifications and improved state tracking ([dac45d5](https://github.com/lotrekagency/mapo-new/commit/dac45d52d14c9b92eac7c0f62abb7da8be405e05))
- **form:** enhance draft persistence with user-specific keys and localStorage cleanup ([420c294](https://github.com/lotrekagency/mapo-new/commit/420c29407e353738a9f4de264e8a3c0fe2930f11))
- **form:** enhance form components with draft persistence and validation registration ([e25e4ce](https://github.com/lotrekagency/mapo-new/commit/e25e4cea21f3332d9c1215215069a812489e8be2))
- **form:** enhance form components, composables and registry ([af0d178](https://github.com/lotrekagency/mapo-new/commit/af0d1782afdcb87e30298ef0a560bcb863db9ae3))
- **form:** enhance language support and improve slot handling in form components ([130c26c](https://github.com/lotrekagency/mapo-new/commit/130c26cc924a8922750abde52baab147398ec4d1))
- **form:** improve form components with enhanced comments, refactoring, and draft handling ([23c62ad](https://github.com/lotrekagency/mapo-new/commit/23c62ad9684bd61275925040db6123b9a1c47bb7))
- **form:** initialize form package ([ed9ab86](https://github.com/lotrekagency/mapo-new/commit/ed9ab8698d5bd1a35ab466118863474cbbd68859))
- **form:** repeater items reuse useMapoForm; add notifyErrors option ([eed1be9](https://github.com/lotrekagency/mapo-new/commit/eed1be98118f2ae6bd8f8fda1be1dc3e8f3923fc))
- **form:** support nested tabs (tab array/slash) and subtabs inside groups ([400e4c6](https://github.com/lotrekagency/mapo-new/commit/400e4c63d0ed76bf82841be4c79b9c5a14b14f33))
- **form:** update README and package.json ([3a72f1c](https://github.com/lotrekagency/mapo-new/commit/3a72f1cfd664facda78721339a29781966ac63fc))

### BREAKING CHANGES

- this is a completely rewritten version of mapo

### Dependencies

- **@mapomodule/store:** upgraded to 2.0.0-beta.1
- **@mapomodule/utils:** upgraded to 2.0.0-beta.1
