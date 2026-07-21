export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/") {
      url.pathname = "/index.html";
    }

    if (!url.pathname.split("/").pop().includes(".")) {
      const htmlUrl = new URL(url);
      htmlUrl.pathname = `${url.pathname}.html`;
      const htmlResponse = await env.ASSETS.fetch(new Request(htmlUrl, request));

      if (htmlResponse.status !== 404) {
        return htmlResponse;
      }
    }

    return env.ASSETS.fetch(new Request(url, request));
  },
};
