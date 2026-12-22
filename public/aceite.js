const token = location.hash.slice(1),
  form = document.querySelector("form"),
  status = document.querySelector("p");
async function submit(agree) {
  try {
    const result = await fetch("/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Elo": "1" },
      body: JSON.stringify({ token, agree, name: form.elements.signer.value }),
    });
    if (!result.ok) throw Error(await result.text());
    const data = await result.json();
    document.querySelector("pre").textContent = data.content;
    form.hidden = Boolean(data.accepted);
    status.textContent = data.accepted
      ? "Aceito por " +
        data.driver +
        " em " +
        new Date(data.accepted).toLocaleString("pt-BR", {
          timeZone: "America/Sao_Paulo",
        }) +
        " (Brasília)"
      : "Confira todos os dados antes de aceitar. O aceite registra seu nome declarado e a data e hora.";
  } catch (err) {
    status.textContent = err.message;
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  submit(true);
};
submit(false);
