/**
 * Política de privacidade, copiada palavra por palavra do texto aprovado pelo dono
 * (contas-e-numeros/privacidade-rascunho.md). Mudou o texto, o dono aprova de novo.
 */
import type { Locale } from "@/i18n/locales";

/** Data de publicação, no formato AAAA-MM-DD. Vazia, a página mostra "[DATA]". */
export const PRIVACY_UPDATED_ON = "2027-01-01";

export const PRIVACY_TEXT: Record<Locale, string> = {
  "pt-BR": `# Política de privacidade

Atualizada em [DATA]

O Otto guarda o que você planeja para você achar depois. Não vendemos seus dados, não mostramos anúncios e não usamos ferramentas que seguem você pela internet.

### Quem cuida dos seus dados

Miguel Hort é responsável pelos dados que o Otto guarda. Para qualquer assunto desta página, mande uma mensagem direta para [@hort.dev no Instagram](https://www.instagram.com/hort.dev) ou um e-mail para [migueldavidhort@gmail.com](mailto:migueldavidhort@gmail.com).

### O que o Otto guarda

- **Sua conta:** e-mail, idioma, data de criação, as redes que você escolheu no começo e quando concluiu ou dispensou os primeiros passos. Se você usa senha, guardamos só uma versão embaralhada, que não dá para ler.
- **Seus cartões:** título, rede, etapa, datas, roteiro, legenda, anotações, séries, modelos e os resultados que você anotar.
- **Suas imagens:** o arquivo que você envia, o tipo, o tamanho e a data. Se a imagem vier pelo Claude, também o nome do arquivo. Se a foto tiver o local onde foi tirada ou dados da câmera, apagamos isso antes de guardar.
- **Conexão com o Claude:** o nome da conexão, o começo da chave e quando ela foi criada, usada e desligada. A chave inteira não fica guardada.
- **Segurança:** dados de cada entrada na conta, como o endereço de internet (IP) e o tipo de navegador, e as tentativas de entrar pelo aplicativo que deram errado.

Pedimos só o que serve para o Otto funcionar e para proteger sua conta.

### Se você entra com o Google

Ele nos envia seu e-mail e dados básicos do perfil, como nome e o link da sua foto de perfil. Isso fica guardado com a sua conta. Usamos o e-mail para criar ou abrir sua conta. O Otto não recebe sua senha e não lê suas mensagens, arquivos nem contatos.

### Se você conecta o Claude

A conexão é opcional. Quando você faz um pedido, o Claude pode ler, criar e mudar seus cartões e juntar imagens a eles. Ele não consegue excluir. O conteúdo passa pela Anthropic, empresa que faz o Claude. Lá valem as regras da sua conta no Claude. Você pode desligar a conexão no Otto quando quiser.

### Suas redes sociais

O Otto não entra nas suas redes e não pede a senha delas.

### Quem mais participa

- **Supabase:** guarda os dados e cuida da entrada na conta.
- **Vercel:** mantém o site no ar.
- **Google:** só se você entrar por ele.
- **GitHub:** entrega o aplicativo do computador e avisa se há versão nova.
- **Anthropic:** só se você conectar o Claude.

O banco de dados e as imagens ficam nos Estados Unidos.

### O que fica no seu navegador

- **Cookies necessários:** manter você dentro da conta, lembrar o idioma e concluir a entrada.
- **Suas preferências:** tema, última rede usada, lembretes e ajustes do teleprompter.
- **Formulário pela metade:** fica alguns segundos na aba quando você troca o idioma, sem a senha.

Para escolher o idioma, usamos o país da sua visita, informado pela Vercel.

Não há cookies de anúncio. O teleprompter não usa sua câmera nem seu microfone.

### Por quanto tempo

Guardamos seus dados enquanto sua conta existir. Se você apaga um cartão ou uma imagem, ele sai do Otto. Registros técnicos podem durar mais um pouco.

### O que você pode pedir

Você pode pedir para ver ou corrigir seus dados, receber uma cópia deles ou apagar seus dados e sua conta.

Mande uma mensagem direta para [@hort.dev no Instagram](https://www.instagram.com/hort.dev) ou um e-mail para [migueldavidhort@gmail.com](mailto:migueldavidhort@gmail.com). Respondemos em até 15 dias.

Antes de entregar, corrigir ou apagar seus dados, pedimos que você crie um cartão no Otto com um código que enviamos, para confirmar que a conta é sua. Se você não consegue entrar na conta, diga isso quando escrever para nós, e procuramos outro jeito de confirmar.

Você também pode procurar a autoridade de proteção de dados do seu país. No Brasil, é a ANPD.

### Idade

O Otto é para pessoas com 18 anos ou mais.

### Se algo mudar

Atualizamos esta página e a data no começo dela.`,
  en: `# Privacy policy

Updated on [DATA]

Otto keeps what you plan so you can find it later. We don't sell your data, show ads, or use tools that follow you around the internet.

### Who looks after your data

Miguel Hort is responsible for the data Otto keeps. For anything on this page, send a direct message to [@hort.dev on Instagram](https://www.instagram.com/hort.dev) or an email to [migueldavidhort@gmail.com](mailto:migueldavidhort@gmail.com).

### What Otto keeps

- **Your account:** email, language, creation date, the networks you chose at the start, and when you finished or skipped the first steps. If you use a password, we only keep a scrambled version that nobody can read.
- **Your cards:** title, network, stage, dates, script, caption, notes, series, templates, and any results you write down.
- **Your images:** the file you upload, its type, size, and date. If the image comes through Claude, its file name too. If a photo includes the place where it was taken or camera details, we delete them before saving it.
- **Your Claude connection:** its name, the start of its key, and when it was created, used, and turned off. The full key is not kept.
- **Security:** details of each login, such as your internet address (IP) and browser type, and failed attempts to log in through the app.

We only ask for what Otto needs to work and to protect your account.

### If you log in with Google

Google sends us your email and basic profile details, such as your name and the link to your profile photo. We keep this with your account. We use the email to create or open your account. Otto never gets your password and doesn't read your messages, files, or contacts.

### If you connect Claude

The connection is optional. When you ask for something, Claude can read, create, and change your cards, and add images to them. It can't delete them. The content goes through Anthropic, the company that makes Claude. The rules of your Claude account apply there. You can turn the connection off in Otto at any time.

### Your social networks

Otto doesn't log in to your social networks and never asks for their passwords.

### Who else is involved

- **Supabase:** stores the data and handles logins.
- **Vercel:** keeps the site running.
- **Google:** only if you log in with it.
- **GitHub:** delivers the computer app and tells it when there is a new version.
- **Anthropic:** only if you connect Claude.

The database and the images are in the United States.

### What stays in your browser

- **Necessary cookies:** they keep you logged in, remember your language, and complete your login.
- **Your preferences:** theme, last network used, reminders, and teleprompter settings.
- **Unfinished forms:** they stay in the tab for a few seconds when you change the language, without the password.

To choose the language, we use the country of your visit, provided by Vercel.

There are no advertising cookies. The teleprompter doesn't use your camera or microphone.

### For how long

We keep your data while your account exists. When you delete a card or an image, it leaves Otto. Technical records may last a little longer.

### What you can ask for

You can ask to see or correct your data, get a copy of it, or have your data and account deleted.

Send a direct message to [@hort.dev on Instagram](https://www.instagram.com/hort.dev) or an email to [migueldavidhort@gmail.com](mailto:migueldavidhort@gmail.com). We reply within 15 days.

Before we send, correct, or delete your data, we ask you to create a card in Otto with a code we send you, to confirm the account is yours. If you can't log in, tell us when you write, and we'll look for another way to confirm it.

You can also contact the data protection authority in your country.

### Age

Otto is for people 18 or older.

### If something changes

We update this page and the date at the top.`,
  es: `# Política de privacidad

Actualizada el [DATA]

Otto guarda lo que planificas para que lo encuentres después. No vendemos tus datos, no mostramos anuncios y no usamos herramientas que te siguen por internet.

### Quién cuida tus datos

Miguel Hort es responsable de los datos que guarda Otto. Para cualquier tema de esta página, envía un mensaje directo a [@hort.dev en Instagram](https://www.instagram.com/hort.dev) o un correo a [migueldavidhort@gmail.com](mailto:migueldavidhort@gmail.com).

### Qué guarda Otto

- **Tu cuenta:** correo, idioma, fecha de creación, las redes que elegiste al comenzar y cuándo terminaste u omitiste los primeros pasos. Si usas contraseña, guardamos solo una versión codificada que nadie puede leer.
- **Tus tarjetas:** título, red, etapa, fechas, guion, texto de la publicación, notas, series, plantillas y los resultados que anotes.
- **Tus imágenes:** el archivo que subes, su tipo, su tamaño y la fecha. Si la imagen llega por Claude, también el nombre del archivo. Si la foto incluye el lugar donde se tomó o datos de la cámara, los borramos antes de guardarla.
- **Conexión con Claude:** el nombre de la conexión, el comienzo de la clave y cuándo se creó, se usó y se desactivó. La clave completa no se guarda.
- **Seguridad:** datos de cada entrada a la cuenta, como la dirección de internet (IP) y el tipo de navegador, y los intentos fallidos de entrar desde la aplicación.

Pedimos solo lo necesario para que Otto funcione y para proteger tu cuenta.

### Si entras con Google

Google nos envía tu correo y datos básicos de tu perfil, como nombre y el enlace de tu foto de perfil. Eso se guarda con tu cuenta. Usamos el correo para crear o abrir tu cuenta. Otto no recibe tu contraseña y no lee tus mensajes, archivos ni contactos.

### Si conectas Claude

La conexión es opcional. Cuando pides algo, Claude puede leer, crear y cambiar tus tarjetas y añadirles imágenes. No puede eliminarlas. El contenido pasa por Anthropic, la empresa que hace Claude. Allí valen las reglas de tu cuenta de Claude. Puedes desactivar la conexión en Otto cuando quieras.

### Tus redes sociales

Otto no entra en tus redes y no pide sus contraseñas.

### Quién más participa

- **Supabase:** guarda los datos y gestiona la entrada a la cuenta.
- **Vercel:** mantiene el sitio en línea.
- **Google:** solo si entras con él.
- **GitHub:** entrega la aplicación de escritorio y avisa si hay una versión nueva.
- **Anthropic:** solo si conectas Claude.

La base de datos y las imágenes están en Estados Unidos.

### Qué queda en tu navegador

- **Cookies necesarias:** mantienen tu sesión, recuerdan el idioma y completan la entrada.
- **Tus preferencias:** tema, última red usada, recordatorios y ajustes del teleprompter.
- **Formulario sin terminar:** queda unos segundos en la pestaña cuando cambias el idioma, sin la contraseña.

Para elegir el idioma, usamos el país de tu visita, informado por Vercel.

No hay cookies de publicidad. El teleprompter no usa tu cámara ni tu micrófono.

### Durante cuánto tiempo

Guardamos tus datos mientras tu cuenta exista. Si borras una tarjeta o una imagen, sale de Otto. Los registros técnicos pueden durar un poco más.

### Qué puedes pedir

Puedes pedir ver o corregir tus datos, recibir una copia de ellos o borrar tus datos y tu cuenta.

Envía un mensaje directo a [@hort.dev en Instagram](https://www.instagram.com/hort.dev) o un correo a [migueldavidhort@gmail.com](mailto:migueldavidhort@gmail.com). Respondemos en un plazo máximo de 15 días.

Antes de entregar, corregir o borrar tus datos, te pedimos que crees una tarjeta en Otto con un código que te enviamos, para confirmar que la cuenta es tuya. Si no puedes entrar en tu cuenta, cuéntanoslo cuando nos escribas y buscaremos otra forma de confirmarlo.

También puedes acudir a la autoridad de protección de datos de tu país.

### Edad

Otto es para personas de 18 años o más.

### Si algo cambia

Actualizamos esta página y la fecha del comienzo.`,
};
