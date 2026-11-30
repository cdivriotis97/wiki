---
title: "Learn Tekton"
description: "Tutorials to learn Tekton and OpenShift Pipelines"
sidebar:
  order: 11
---

If you are new to Tekton there are some great tutorials to get you started. 

* [IBM Tekton tutorial](https://github.com/IBM/tekton-tutorial-openshift)
* [Red Hat Scholars Tekton Tutorial](https://redhat-scholars.github.io/tekton-tutorial/tekton-tutorial/index.html)
* [OpenShift Pipelines Tutorial](https://github.com/openshift/pipelines-tutorial)

:::note[Always check the version]
Remember to check what version of Tekton is installed in your environment vs what version the tutorial or documentation is based on. The Red Hat Scholars Tekton Tutorial has a [Setup](https://redhat-scholars.github.io/tekton-tutorial/tekton-tutorial/setup.html) page which calls out the version of Tekton, the Tekton CLI and all other tools which the tutorial is based on.
:::

:::caution[Here be dragons]
Note that at time of writing, some CRDs in Tekton are in Beta release while some are still in Tech Preview. Things may change in a breaking way.
:::

There is also a [Tekton docs](https://tekton.dev/docs/) site. Note though that this only shows documentation for the latest version of Tekton, and the links in the top right nav to other versions just send you to GitHub. I hope that once Tekton has a GA release under it's belt the docs will be versioned as per any other enterprise-grade tool. 
