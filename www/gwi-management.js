// Management uses HA services and cached discovery. No provider credentials enter the UI.
import {languageOf,mapModel,operationFeedback,isLocalHaPath} from './gwi-map-model.js?v=0.16.2';

const WORDS={
 en:{title:'Network management',intro:'Map Wi-Fi points to Home Assistant areas and launch network actions.',network:'Network',refresh:'Refresh view',loading:'Loading management…',empty:'Connect a Google account to manage a network.',admin:'A Home Assistant administrator is required to manage this network.',failed:'Management is unavailable. Check the integration and try refreshing.',unavailable:'This network is unavailable. Wait for a successful update.',areas:'Points and areas',areaLabel:'Area',areaHint:'Each device gets a WiFi associated area sensor based on its current wireless point. This estimates coverage rather than physical presence. Device areas stay unchanged unless area following is enabled below.',unmapped:'No area mapped',save:'Save area',saved:'Area mapping saved.',online:'Online',offline:'Offline or unknown',names:'Review unnamed devices',nameHint:'Suggestions use an exact MAC match with Home Assistant. Personalized Google names and ambiguous matches are preserved.',nameLimit:'Automatic naming starts disabled.',noNames:'No unnamed devices with an unambiguous HA MAC match.',proposed:'Suggested HA name',google:'Google name',copy:'Copy suggested name',copied:'Name copied. Apply it in Google Home.',copyFailed:'Copy unavailable. Select and copy the suggested name below.',guide:'Google naming instructions',actions:'Quick actions',actionHint:'Requests are sent only after confirmation. Tests may affect throughput; restarts temporarily interrupt connectivity.',restart_network:'Restart network',restart_point:'Restart point',test_internet:'Test Internet speed',test_mesh:'Test mesh to primary',test_local:'Test local speed',test_clients:'Test WiFi clients',confirm:'Confirm request',cancel:'Cancel',confirmHint:'Send this request to the selected target?',sending:'Sending request…',accepted:'Google accepted the request. Completion is not yet confirmed.',completed:'Google reports the operation completed.',unconfirmed:'The result is unconfirmed. Check the action status before sending again.',actionFailed:'The request failed or its delivery is unconfirmed. Check the action status before sending again.',latest:'Latest operation',status:'Status',primary:'Primary point',selectName:'Suggested device name'},
 pt:{title:'Gestão da rede',intro:'Mapeie os points às divisões do Home Assistant e execute ações na rede.',network:'Rede',refresh:'Atualizar vista',loading:'A carregar gestão…',empty:'Ligue uma conta Google para gerir uma rede.',admin:'A gestão desta rede requer um administrador do Home Assistant.',failed:'Gestão indisponível. Verifique a integração e atualize a vista.',unavailable:'Esta rede está indisponível. Aguarde uma atualização bem-sucedida.',areas:'Points e divisões',areaLabel:'Divisão',areaHint:'Cada dispositivo recebe um sensor de divisão associada ao Wi-Fi, baseado no point atual. É uma estimativa da cobertura e não da presença física. As divisões dos dispositivos mantêm-se, salvo se ativar o acompanhamento abaixo.',unmapped:'Sem divisão mapeada',save:'Guardar divisão',saved:'Associação à divisão guardada.',online:'Online',offline:'Offline ou desconhecido',names:'Rever dispositivos sem nome',nameHint:'As sugestões usam uma correspondência exata de MAC com o Home Assistant. Nomes Google personalizados e correspondências ambíguas são preservados.',nameLimit:'A renomeação automática começa desativada.',noNames:'Sem dispositivos sem nome com uma correspondência MAC inequívoca no HA.',proposed:'Nome HA sugerido',google:'Nome Google',copy:'Copiar nome sugerido',copied:'Nome copiado. Aplique-o no Google Home.',copyFailed:'Não foi possível copiar. Selecione e copie o nome sugerido abaixo.',guide:'Instruções Google para os nomes',actions:'Ações rápidas',actionHint:'Os pedidos só são enviados após confirmação. Os testes podem afetar o débito; os reinícios interrompem temporariamente a ligação.',restart_network:'Reiniciar rede',restart_point:'Reiniciar point',test_internet:'Testar velocidade da Internet',test_mesh:'Testar mesh até ao principal',test_local:'Testar velocidade local',test_clients:'Testar clientes WiFi',confirm:'Confirmar pedido',cancel:'Cancelar',confirmHint:'Enviar este pedido ao destino selecionado?',sending:'A enviar pedido…',accepted:'A Google aceitou o pedido. A conclusão ainda não foi confirmada.',completed:'A Google indica que a operação terminou.',unconfirmed:'O resultado não foi confirmado. Verifique o estado da ação antes de repetir.',actionFailed:'O pedido falhou ou a entrega não foi confirmada. Verifique o estado da ação antes de repetir.',latest:'Última operação',status:'Estado',primary:'Point principal',selectName:'Nome sugerido do dispositivo'},
};
Object.assign(WORDS.en,{
 areaFollowing:'Client device areas',areaFollowingHint:'Move connected wireless devices to the area mapped to their current Wi-Fi Point. Disconnected, wired or unmapped devices keep their last area. Disable this to keep manual device areas.',
 followAreas:'Automatically follow Wi-Fi Point areas',followMatched:'Also move matching Home Assistant devices',followMatchedHint:'Includes devices from other integrations with an exact MAC match. Their area will also follow the point, which can change the targets of area-based automations.',
 saveFollowing:'Save area following',areaFollowingSaved:'Area-following settings saved.',areaFollowingFailed:'Area-following settings could not be saved.',areaFollowingUpgrade:'A full integration update and HA restart are required to enable device area following.',
});
Object.assign(WORDS.pt,{
 areaFollowing:'Divisões dos dispositivos',areaFollowingHint:'Move os dispositivos Wi-Fi ligados para a divisão mapeada do point atual. Dispositivos desligados, por cabo ou sem divisão mapeada mantêm a última divisão. Desative para manter divisões manuais.',
 followAreas:'Acompanhar automaticamente a divisão do Wi-Fi Point',followMatched:'Mover também os dispositivos correspondentes do Home Assistant',followMatchedHint:'Inclui dispositivos de outras integrações com correspondência exata de MAC. A divisão também acompanha o point, o que pode alterar os alvos de automações por divisão.',
 saveFollowing:'Guardar acompanhamento da divisão',areaFollowingSaved:'Configuração de acompanhamento da divisão guardada.',areaFollowingFailed:'Não foi possível guardar a configuração de acompanhamento da divisão.',areaFollowingUpgrade:'É necessário atualizar a integração completa e reiniciar o HA para ativar o acompanhamento da divisão dos dispositivos.',
});
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
Object.assign(WORDS.en,{nameLimit:'Optional automatic naming changes only generic Google names with an exact HA MAC match. Existing personalized names are preserved. Changes are verified by reading Google again. Automatic naming starts disabled.',enableNames:'Enable automatic naming',disableNames:'Disable automatic naming',resumeNames:'Resume automatic naming',applyName:'Apply name in Google',undoName:'Undo name change',verifyName:'Verify result',recentNames:'Recent name changes',nameConfirm:'This changes device display names in the selected Google Home network. Only generic names with an unambiguous HA MAC match are eligible.',nameSaved:'Name change verified in Google.',nameUnconfirmed:'The name change is unconfirmed. Use Verify result; the request will not be repeated automatically.',nameRejected:'Google rejected the request. Automatic naming is paused.',namesEnabled:'Automatic naming enabled for this network.',namesDisabled:'Automatic naming disabled for this network.',namesStatus:'Automatic naming',enabled:'Enabled',disabled:'Disabled',paused:'Paused',verified:'Verified',unconfirmed:'Awaiting verification',rejected:'Rejected',cancelled:'Cancelled',idle:'Idle',renamedCount:'Verified changes',pendingCount:'Awaiting verification',refreshNames:'Refresh view to review the latest name changes.'});
Object.assign(WORDS.pt,{nameLimit:'A renomeação automática opcional altera apenas nomes Google genéricos com correspondência MAC exata no HA. Os nomes personalizados são preservados. Cada alteração é confirmada com uma nova leitura da Google. A opção começa desativada.',enableNames:'Ativar renomeação automática',disableNames:'Desativar renomeação automática',resumeNames:'Retomar renomeação automática',applyName:'Aplicar nome na Google',undoName:'Desfazer alteração de nome',verifyName:'Verificar resultado',recentNames:'Alterações de nomes recentes',nameConfirm:'Esta ação altera os nomes apresentados na rede Google Home selecionada. Só são elegíveis nomes genéricos com correspondência MAC inequívoca no HA.',nameSaved:'Alteração de nome confirmada na Google.',nameUnconfirmed:'A alteração do nome não está confirmada. Use Verificar resultado; o pedido não será repetido automaticamente.',nameRejected:'A Google rejeitou o pedido. A renomeação automática está em pausa.',namesEnabled:'Renomeação automática ativada nesta rede.',namesDisabled:'Renomeação automática desativada nesta rede.',namesStatus:'Renomeação automática',enabled:'Ativada',disabled:'Desativada',paused:'Em pausa',verified:'Confirmada',unconfirmed:'A aguardar confirmação',rejected:'Rejeitada',cancelled:'Cancelada',idle:'Sem alterações',renamedCount:'Alterações confirmadas',pendingCount:'A aguardar confirmação',refreshNames:'Atualize a vista para rever as alterações de nomes mais recentes.'});
Object.assign(WORDS.en,{nameUndoConfirm:'Restore the previous Google label after checking the current name and MAC. This client will be excluded from future automatic naming.',nameExcluded:'Excluded from automatic naming after undo. You can still apply this suggestion manually.'});
Object.assign(WORDS.pt,{nameUndoConfirm:'Restaurar o nome Google anterior após confirmar o nome e MAC atuais. Este cliente ficará excluído de futuras renomeações automáticas.',nameExcluded:'Excluído da renomeação automática após desfazer. Pode aplicar esta sugestão manualmente.'});
Object.assign(WORDS.en,{manualNames:'Rename now',manualHint:'Rename selected suggestions or all eligible suggestions once, without enabling automatic naming.',selectDevice:'Select device',selectAll:'Select all eligible devices',selectionCount:'{selected} of {eligible} eligible devices selected',renameSelected:'Rename selected',renameAll:'Rename all eligible',batchHint:'Review every proposed change below. Requests run one at a time and stop on a rejected or unconfirmed result. This does not enable automatic naming. Keep this page open until the batch finishes.',batchDevices:'{count} devices',batchRunning:'Renaming {current} of {total} · {name}',batchSummary:'{verified} verified · {skipped} skipped · {remaining} not sent',batchComplete:'One-time renaming finished.',batchStopped:'One-time renaming stopped. Review the results before starting another batch.',batchProgress:'One-time rename progress',stopBatch:'Stop after current device',batchStopping:'Stopping after the current device. Its request may still complete.',skipped:'Preview changed; no request sent',sendingName:'Sending and verifying',notSent:'Not sent'});
Object.assign(WORDS.pt,{manualNames:'Renomear agora',manualHint:'Renomeie uma vez as sugestões selecionadas ou todas as elegíveis, sem ativar a renomeação automática.',selectDevice:'Selecionar dispositivo',selectAll:'Selecionar todos os dispositivos elegíveis',selectionCount:'{selected} de {eligible} dispositivos elegíveis selecionados',renameSelected:'Renomear selecionados',renameAll:'Renomear todos os elegíveis',batchHint:'Reveja cada alteração abaixo. Os pedidos são enviados um de cada vez e param se houver rejeição ou falta de confirmação. Isto não ativa a renomeação automática. Mantenha esta página aberta até terminar.',batchDevices:'{count} dispositivos',batchRunning:'A renomear {current} de {total} · {name}',batchSummary:'{verified} confirmados · {skipped} ignorados · {remaining} não enviados',batchComplete:'Renomeação pontual terminada.',batchStopped:'Renomeação pontual interrompida. Reveja os resultados antes de iniciar outro lote.',batchProgress:'Progresso da renomeação pontual',stopBatch:'Parar após o dispositivo atual',batchStopping:'A parar após o dispositivo atual. O pedido em curso ainda pode terminar.',skipped:'A sugestão mudou; nenhum pedido enviado',sendingName:'A enviar e verificar',notSent:'Não enviado'});
const button=(text,action)=>{const n=node('button',text);n.type='button';n.addEventListener('click',action);return n;};
Object.assign(WORDS.en,{batchHint:'Review every proposed change below. Up to {limit} devices run at once, with individual identity checks and verification. New requests stop on a rejected or unconfirmed result; requests already in progress may still complete. This does not enable automatic naming. Keep this page open until the batch finishes.',batchWorking:'{active} in progress · {done} of {total} checked',batchSummary:'{verified} verified · {active} in progress · {skipped} skipped · {review} to review · {remaining} not sent',stopBatch:'Stop pending requests',batchStopping:'Stopping new requests. {active} requests are still in progress and may complete.',batchConcurrency:'Up to {limit} devices at once',batchUpgrade:'The installed backend supports one device at a time. Update the complete integration for parallel renaming.',batchRefreshFailed:'Could not refresh the verified management view. Remaining requests were not sent.'});
Object.assign(WORDS.pt,{batchHint:'Reveja cada alteração abaixo. São processados até {limit} dispositivos em simultâneo, com validação da identidade e confirmação individuais. Novos pedidos param se houver rejeição ou falta de confirmação; os que já estão em curso podem terminar. Isto não ativa a renomeação automática. Mantenha esta página aberta até terminar.',batchWorking:'{active} em curso · {done} de {total} verificados',batchSummary:'{verified} confirmados · {active} em curso · {skipped} ignorados · {review} para rever · {remaining} não enviados',stopBatch:'Parar pedidos pendentes',batchStopping:'A parar novos pedidos. Existem {active} pedidos em curso que ainda podem terminar.',batchConcurrency:'Até {limit} dispositivos em simultâneo',batchUpgrade:'O backend instalado suporta um dispositivo de cada vez. Atualize a integração completa para renomear em paralelo.',batchRefreshFailed:'Não foi possível atualizar a vista de gestão confirmada. Os pedidos restantes não foram enviados.'});
Object.assign(WORDS.en,{concurrencyLabel:'Simultaneous name requests',concurrencyHelp:'Choose 1–10 per network. Applies to the next group; requests already sent can finish. Saving does not rename devices or enable automatic naming.',concurrencySave:'Save request limit',concurrencySaved:'Simultaneous name request limit saved.',concurrencyFailed:'Could not save the request limit.',concurrencyInvalid:'Enter a whole number from 1 to 10.',concurrencyUpgrade:'Update the complete integration and reload it to configure the request limit.'});
Object.assign(WORDS.pt,{concurrencyLabel:'Pedidos de nomes em simultâneo',concurrencyHelp:'Escolha de 1 a 10 por rede. Aplica-se ao próximo grupo; os pedidos já enviados podem terminar. Guardar não renomeia dispositivos nem ativa a renomeação automática.',concurrencySave:'Guardar limite de pedidos',concurrencySaved:'Limite de pedidos de nomes em simultâneo guardado.',concurrencyFailed:'Não foi possível guardar o limite de pedidos.',concurrencyInvalid:'Introduza um número inteiro de 1 a 10.',concurrencyUpgrade:'Atualize a integração completa e recarregue-a para configurar o limite de pedidos.'});
Object.assign(WORDS.en,{names:'Review device names',nameHint:'Review every Google name that differs from its unambiguous exact-MAC Home Assistant match. Personalized names require additional manual approval.',noNames:'No different Google/HA names with an unambiguous exact-MAC match.',nameLimit:'Optional automatic naming changes only generic or verified Shelly factory labels to meaningful HA names. Personalized labels require manual approval. Automatic naming starts disabled.',nameConfirm:'Review the Google name, proposed HA name and selected network before confirming. This one-time request does not enable automatic naming.',personalizedName:'Personalized Google name',factoryName:'Verified Shelly factory label',manualReview:'Manual approval required',overrideHint:'This preview includes protected name differences. Confirm explicitly before replacing a personalized Google label or using a factory/default HA name.',overrideConsent:'I approve replacing the protected names shown in this preview.'});
Object.assign(WORDS.pt,{names:'Rever nomes dos dispositivos',nameHint:'Reveja todos os nomes Google diferentes do nome no HA, com correspondência MAC exata e inequívoca. Os nomes personalizados exigem aprovação manual adicional.',noNames:'Sem nomes Google/HA diferentes com correspondência MAC exata e inequívoca.',nameLimit:'A renomeação automática opcional altera apenas nomes genéricos ou nomes de fábrica Shelly verificados para nomes HA úteis. Os nomes personalizados exigem aprovação manual. A opção começa desativada.',nameConfirm:'Reveja o nome Google, o nome HA proposto e a rede selecionada antes de confirmar. Este pedido pontual não ativa a renomeação automática.',personalizedName:'Nome Google personalizado',factoryName:'Nome de fábrica Shelly verificado',manualReview:'Aprovação manual necessária',overrideHint:'Esta revisão inclui diferenças de nomes protegidas. Confirme explicitamente antes de substituir um nome Google personalizado ou usar um nome HA de fábrica/predefinido.',overrideConsent:'Aprovo a substituição dos nomes protegidos apresentados nesta revisão.'});
Object.assign(WORDS.en,{autoNameConfirm:'Enable ongoing automatic naming for generic or verified Shelly factory labels in this network. Personalized Google names remain protected.'});
Object.assign(WORDS.pt,{autoNameConfirm:'Ativar a renomeação automática contínua de nomes genéricos ou de fábrica Shelly verificados nesta rede. Os nomes Google personalizados continuam protegidos.'});
Object.assign(WORDS.en,{proposed:'Name to apply in Google',editableHint:'Edit the proposed name before confirming. The HA device name stays unchanged.',keepName:'Keep current Google name',keepConfirm:'Accept this Google name locally. It stays out of suggestions and automatic naming while its name and MAC remain the same. No Google request is sent.',acceptedNames:'Accepted Google names',acceptedHint:'These names stay hidden from suggestions. Review again to restore a suggestion, or edit the Google name later from the Google WiFi device page.',reviewName:'Review name again',reviewConfirm:'Return this device to name review. If automatic naming is already enabled, it may consider this device again.',reviewAccepted:'Current Google name accepted. No Google name was changed.',reviewRestored:'The device is back in name review.',invalidName:'Use 1–32 printable characters for the Google name.',keepInstead:'This is already the Google name. Use Keep current Google name to accept it.',openNameDevice:'Open device name controls',deviceNameHint:'The Google WiFi device page also has a name draft and an Apply reviewed Google name button.'});
Object.assign(WORDS.pt,{proposed:'Nome a aplicar na Google',editableHint:'Edite o nome proposto antes de confirmar. O nome do dispositivo no HA mantém-se.',keepName:'Manter nome Google atual',keepConfirm:'Aceitar este nome Google localmente. Não volta às sugestões nem à renomeação automática enquanto o nome e o MAC se mantiverem. Não é enviado nenhum pedido à Google.',acceptedNames:'Nomes Google aceites',acceptedHint:'Estes nomes ficam fora das sugestões. Volte a rever para recuperar a sugestão, ou edite o nome Google mais tarde na página do dispositivo Google WiFi.',reviewName:'Voltar a rever nome',reviewConfirm:'Voltar a incluir este dispositivo na revisão de nomes. Se a renomeação automática já estiver ativa, poderá voltar a considerar este dispositivo.',reviewAccepted:'Nome Google atual aceite. Nenhum nome Google foi alterado.',reviewRestored:'O dispositivo voltou à revisão de nomes.',invalidName:'Utilize 1–32 caracteres imprimíveis para o nome Google.',keepInstead:'Este já é o nome Google. Utilize Manter nome Google atual para o aceitar.',openNameDevice:'Abrir controlos do nome do dispositivo',deviceNameHint:'A página do dispositivo Google WiFi também inclui um rascunho do nome e um botão Aplicar nome Google revisto.'});
Object.assign(WORDS.en,{invalidName:'Use 1–32 printable characters for the Google name.',nameLength:'Name length: {used}/32',nameTooLong:'This name exceeds Google’s 32-character limit. Shorten it before applying; it will not be truncated or sent automatically.',nameRejected:'Google rejected the name change. Review the reason below before trying again.',nameFailureOld:'The Google error details were not saved for this older attempt.',nameFailureInvalid:'Google refused the supplied value. Check the name before trying again.',nameFailurePermission:'Google refused permission. Check that the signed-in account can manage this Wi-Fi network.',nameFailureAuth:'Google rejected authentication. Reauthenticate the integration before trying again.',nameFailureNotFound:'Google could not find this client. Refresh the device list.',nameFailureConflict:'Google reported a conflict. Refresh the name and review it again.',nameFailureRate:'Google limited requests. Wait before starting another batch.',nameFailureUnavailable:'Google is temporarily unavailable. Delivery is unconfirmed; verify the result before resending.',nameFailureReadback:'The request was accepted, but its result could not be read back. Use Verify result; no request was repeated.',nameFailureMismatch:'The name or MAC read back from Google did not match. Use Verify result before resending.',nameFailureResponse:'The response could not be matched to this device and name. Refresh history and verify before resending.',nameFailureDelivery:'Delivery could not be confirmed. Refresh history and verify before resending; no request was repeated.',nameFailureRejected:'Google refused this request without a more specific recognized reason.',nameFailureCancelled:'The request was cancelled before it was sent.',nameFailureIdentity:'The device identity or name changed. No rename was sent; refresh the preview.',nameFailureOffline:'The client must be connected. No rename was sent.',nameFailurePending:'An earlier request is unconfirmed. Verify it before sending another.',nameFailurePreflight:'Fresh device identity could not be confirmed. No rename was sent; refresh the preview.'});
Object.assign(WORDS.pt,{invalidName:'Utilize 1–32 caracteres imprimíveis para o nome Google.',nameLength:'Tamanho do nome: {used}/32',nameTooLong:'Este nome excede o limite de 32 caracteres da Google. Encurte-o antes de aplicar; não será truncado nem enviado automaticamente.',nameRejected:'A Google rejeitou a alteração de nome. Reveja o motivo abaixo antes de tentar novamente.',nameFailureOld:'Os detalhes do erro Google não foram guardados nesta tentativa antiga.',nameFailureInvalid:'A Google recusou o valor enviado. Reveja o nome antes de tentar novamente.',nameFailurePermission:'A Google recusou a permissão. Confirme que a conta autenticada pode gerir esta rede Wi-Fi.',nameFailureAuth:'A Google rejeitou a autenticação. Volte a autenticar a integração antes de tentar novamente.',nameFailureNotFound:'A Google não encontrou este dispositivo. Atualize a lista de dispositivos.',nameFailureConflict:'A Google comunicou um conflito. Atualize o nome e volte a revê-lo.',nameFailureRate:'A Google limitou os pedidos. Aguarde antes de iniciar outro lote.',nameFailureUnavailable:'A Google está temporariamente indisponível. O envio não está confirmado; verifique o resultado antes de reenviar.',nameFailureReadback:'O pedido foi aceite, mas não foi possível ler o resultado. Utilize Verificar resultado; nenhum pedido foi repetido.',nameFailureMismatch:'O nome ou MAC lido na Google não correspondeu. Utilize Verificar resultado antes de reenviar.',nameFailureResponse:'Não foi possível associar a resposta a este dispositivo e nome. Atualize o histórico e verifique antes de reenviar.',nameFailureDelivery:'Não foi possível confirmar o envio. Atualize o histórico e verifique antes de reenviar; nenhum pedido foi repetido.',nameFailureRejected:'A Google recusou o pedido sem um motivo específico reconhecido.',nameFailureCancelled:'O pedido foi cancelado antes de ser enviado.',nameFailureIdentity:'A identidade ou o nome do dispositivo mudou. Nenhum pedido foi enviado; atualize a pré-visualização.',nameFailureOffline:'O dispositivo tem de estar ligado. Nenhum pedido foi enviado.',nameFailurePending:'Existe um pedido anterior por confirmar. Verifique-o antes de enviar outro.',nameFailurePreflight:'Não foi possível confirmar a identidade atual do dispositivo. Nenhum pedido foi enviado; atualize a pré-visualização.'});
Object.assign(WORDS.en,{keepSelected:'Keep current Google names for selected',selectReviewable:'Select all reviewable devices',reviewSelection:'{selected} of {eligible} devices selected · {renameable} eligible to rename',keepBatchHint:'Keep the current Google names listed below and hide these devices from future suggestions. This saves local review decisions only; it sends no Google requests and does not enable automatic naming.',keepBatchWorking:'Keeping current Google names · {active} in progress · {done} of {total} checked',keepBatchComplete:'Kept {kept} current Google names locally.',keepBatchStopped:'Stopped keeping current Google names. Review the individual results before continuing.',keepBatchSummary:'{kept} kept · {active} in progress · {skipped} skipped · {review} to review · {remaining} not processed',keepBatchStopping:'Stopping new local decisions. {active} are still in progress.',savingReview:'Saving local review',kept:'Current Google name kept',keepUnconfirmed:'The local decision was not confirmed. Refresh the accepted names before trying again. No Google request was sent.',keepStop:'Stop pending local decisions'});
Object.assign(WORDS.pt,{keepSelected:'Manter nomes Google dos selecionados',selectReviewable:'Selecionar todos os dispositivos para revisão',reviewSelection:'{selected} de {eligible} dispositivos selecionados · {renameable} elegíveis para renomear',keepBatchHint:'Manter os nomes Google atuais abaixo e retirar estes dispositivos das sugestões futuras. Guarda apenas decisões locais; não envia pedidos à Google nem ativa a renomeação automática.',keepBatchWorking:'A manter nomes Google atuais · {active} em curso · {done} de {total} verificados',keepBatchComplete:'Mantidos {kept} nomes Google atuais localmente.',keepBatchStopped:'Manutenção dos nomes Google interrompida. Reveja os resultados individuais antes de continuar.',keepBatchSummary:'{kept} mantidos · {active} em curso · {skipped} ignorados · {review} para rever · {remaining} por processar',keepBatchStopping:'A parar novas decisões locais. Ainda há {active} em curso.',savingReview:'A guardar revisão local',kept:'Nome Google atual mantido',keepUnconfirmed:'A decisão local não foi confirmada. Atualize os nomes aceites antes de tentar novamente. Não foi enviado nenhum pedido à Google.',keepStop:'Parar decisões locais pendentes'});
Object.assign(WORDS.en,{keepProgress:'Keep current Google names progress'});
Object.assign(WORDS.pt,{keepProgress:'Progresso da manutenção dos nomes Google atuais'});
Object.assign(WORDS.en,{nameConfirm:'Review the current and chosen Google names and the selected network before confirming. The HA device name stays unchanged. This one-time request does not enable automatic naming.'});
Object.assign(WORDS.pt,{nameConfirm:'Reveja o nome Google atual, o nome escolhido e a rede selecionada antes de confirmar. O nome do dispositivo no HA mantém-se. Este pedido pontual não ativa a renomeação automática.'});
const CSS=`*{box-sizing:border-box}
:host{display:block;container-type:inline-size;overflow-wrap:anywhere;padding:20px;color:var(--primary-text-color);font:14px/1.5 var(--paper-font-body1_-_font-family,system-ui)}
h1{font-size:24px;margin:0}
h2{font-size:19px;margin:0 0 8px}
h3{font-size:16px;margin:0}
p{color:var(--secondary-text-color);margin:6px 0 14px;max-width:85ch}
.toolbar,.buttons{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.page-header{display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap}
.page-heading{flex:1 1 240px;min-width:0}
.page-heading p{margin-bottom:0}
.toolbar{margin:0;align-items:flex-end;flex:1 1 320px}
.toolbar.embedded{flex:0 0 auto}
.refresh-icon{display:none}
.page-status:empty,.feedback:empty{margin:0}
.toolbar label{display:grid;gap:6px;min-width:0;flex:1 1 220px}
.toolbar select,.point select{width:100%;min-width:0}
section{background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:16px;padding:20px;margin:18px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px}
.points-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.candidates{grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))}
.point,.candidate,.action-target{border:1px solid var(--divider-color);border-radius:12px;padding:16px;min-width:0;overflow-wrap:anywhere}
.point{display:flex;flex-direction:column;align-items:stretch}
.point label{display:grid;gap:6px;margin:10px 0}
.point button{align-self:flex-start}
.point h3{min-height:1.5em}
.point label{margin-top:auto;padding-top:10px}
.candidates{margin:16px 0}
.candidate{margin-top:10px}
.candidates .candidate{margin:0;display:flex;flex-direction:column}
.candidate-actions{margin-top:auto;padding-top:4px}
.name-kind{padding:7px 10px;border:1px solid var(--divider-color);border-radius:8px;font-size:12px}
.override-consent{display:flex;align-items:flex-start;gap:10px;padding:12px;border:1px solid var(--warning-color,#ad7410);border-radius:8px;margin:12px 0}
.override-consent input{flex:0 0 20px;width:20px;min-height:20px;padding:0;margin:3px 0 0}
.candidate input[type=checkbox]{flex-shrink:0;padding:0}
.candidate input{width:100%;box-sizing:border-box;margin:6px 0 12px}
.meta{font-size:12px;color:var(--secondary-text-color)}
button,select,input{font:inherit;color:inherit;border:1px solid var(--divider-color);border-radius:8px;background:var(--card-background-color);padding:9px 12px;min-height:44px;max-width:100%}
button{cursor:pointer}
button.danger{color:var(--error-color,#b3261e);border-color:currentColor}
.confirmation .buttons{margin-top:12px}
.name-settings-actions{margin:12px 0 20px}
.concurrency-setting{margin:16px 0;padding:14px;border:1px solid var(--divider-color);border-radius:10px}
.concurrency-setting label{display:grid;gap:6px}
.concurrency-setting input{width:100px}
.concurrency-setting .buttons{align-items:flex-end}
.concurrency-setting p{margin-bottom:0}
.name-history{margin-top:16px;border:1px solid var(--divider-color);border-radius:10px;padding:0 14px}
.name-history summary{cursor:pointer;min-height:48px;padding:12px 0;font-weight:600}
.name-history summary:focus-visible{outline:3px solid var(--primary-color);outline-offset:2px}
.automatic-settings{margin-top:20px;border:1px solid var(--divider-color);border-radius:10px;padding:0 14px}
.automatic-settings>summary{display:flex;align-items:center;gap:10px;min-height:48px;cursor:pointer;font-weight:600;list-style:none}
.automatic-settings>summary::-webkit-details-marker{display:none}
.automatic-settings>summary::before{content:'▸';color:var(--primary-color)}
.automatic-settings[open]>summary::before{content:'▾'}
.automatic-settings>summary:focus-visible{outline:3px solid var(--primary-color);outline-offset:2px}
.automatic-state{margin-inline-start:auto;background:var(--secondary-background-color);border-radius:8px;padding:3px 8px;font-size:12px;font-weight:400}
.name-controls{position:sticky;top:var(--gwi-sticky-offset,0px);z-index:1;padding:12px 0;background:var(--card-background-color);border-bottom:1px solid var(--divider-color);margin-bottom:16px}
.select-all{display:flex;align-items:center;gap:8px;min-height:44px;min-width:0}
.select-all input{flex-shrink:0;padding:0}
button:disabled{opacity:.5;cursor:default}
button:focus-visible,select:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid var(--primary-color);outline-offset:2px}
.primary{background:var(--primary-color);color:var(--text-primary-color,#fff);border-color:transparent}
.notice{background:var(--secondary-background-color);border-radius:10px;padding:12px}
.feedback{white-space:pre-line;overflow-wrap:anywhere}
.confirmation{border:2px solid var(--primary-color);padding:16px;border-radius:12px;margin:12px 0}
.confirmation p{color:inherit}
a{color:var(--primary-color)}
[hidden]{display:none!important}
@media(max-width:500px){:host{padding:12px}
section{padding:14px}
.toolbar label{min-width:0;width:100%}
.buttons button{flex:1 1 120px}
}
@container(max-width:640px){.points-grid{grid-template-columns:minmax(0,1fr)}.name-controls{position:static}
.buttons button{flex:1 1 140px}
.select-all{flex-basis:100%}
}
@container(max-width:480px){.toolbar.embedded .refresh-icon{display:block}
.toolbar.embedded .refresh-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
.toolbar.embedded button{width:44px;padding:10px}
.page-header{gap:12px}
section{padding:14px}
.name-settings-actions a{flex-basis:100%}
}
`;

export class GwiManagement extends HTMLElement {
 constructor(){super();this.attachShadow({mode:'open'});this._generation=0;this._drafts=new Map();this._nameDrafts=new Map();this._selectedNames=new Map();}
 setConfig(value){if(value?.locations_path!=null&&!isLocalHaPath(value.locations_path))throw Error('locations_path must be a local HA path');this._config=value||{};if(this._connected&&this._hass)this._update();}
 connectedCallback(){this._connected=true;this._inventory=null;if(this._hass)this._update();}
 disconnectedCallback(){this._connected=false;this._generation++;this._loading=false;this._attempted=false;if(this._batch)this._batch.stopRequested=true;}
 set hass(value){this._hass=value;if(this._connected)this._update();}
 _update(){
  const language=languageOf(this._hass),admin=this._hass?.user?.is_admin===true;
  if(language!==this._language||!this._built){this._language=language;this._build();}
  this._networkLabel.hidden=this._config?.hide_network_selector===true;
  this._toolbar.classList.toggle('embedded',this._networkLabel.hidden);
  this._admin=admin;
  const networks=mapModel(this._hass?.states,this._config).filter(n=>n.source==='google_cloud');
  const signature=JSON.stringify(networks.map(n=>[n.scope,n.name,n.locationName]));
  if(signature!==this._networksSignature){
   this._networksSignature=signature;this._selector.replaceChildren();
   for(const n of networks){const option=node('option',(n.locationName?n.locationName+' · ':'')+n.name);option.value=n.scope;this._selector.append(option);}
  }
  this._networks=networks;
  if(!networks.some(n=>n.scope===this._scope))this._changeScope(networks[0]?.scope);
  this._selector.value=this._scope||'';
  const network=this._network();
  this._selector.disabled=this._busy||!admin;
  this._refresh.disabled=this._busy||this._loading||!admin||!network;
  if(!admin||!network){
   this._generation++;this._loading=false;this._data=null;this._attempted=false;this._confirmation=null;this._content.replaceChildren();
   this._say(!admin?'admin':!network?'empty':'unavailable');return;
  }
  if(network.unavailable)this._say('unavailable');
  if(!this._data&&!this._loading&&!this._attempted)this._load();
  else if(this._data&&!this._loading&&!this._busy&&!network.unavailable&&this._inventory!==this._nameInventory()&&!this.shadowRoot.activeElement&&!this._selectedNames.size&&!this._confirmation&&!this._nameConfirmHost?.children.length)this._load(true);
  this._updateFeedback();this._updateDisabled();
 }
 _network(){return this._networks?.find(n=>n.scope===this._scope);}
 _nameInventory(){return JSON.stringify([this._network()?.nameSync?.review_revision,...Object.entries(this._hass?.states||{}).filter(([,s])=>s.attributes?.gwi_scope===this._scope&&s.attributes.gwi_kind==='client'&&s.attributes.gwi_metric==='point').map(([id,s])=>[id,s.attributes.google_name,s.attributes.ha_device_name,s.attributes.mac_address]).sort((a,b)=>a[0].localeCompare(b[0]))]);}
 _build(){
  this._built=true;this._networksSignature=null;this._confirmation=null;
  this.shadowRoot.replaceChildren(node('style',CSS));
  const header=node('header');header.className='page-header';const heading=node('div');heading.className='page-heading';heading.append(node('h1',this._t('title')),node('p',this._t('intro')));header.append(heading);
  const toolbar=node('div');toolbar.className='toolbar';const label=node('label',this._t('network'));
  this._toolbar=toolbar;this._networkLabel=label;
  this._selector=node('select');this._selector.addEventListener('change',()=>{this._changeScope(this._selector.value);this._update();});
  label.append(this._selector);this._refresh=button('',()=>this._load());this._refresh.setAttribute('aria-label',this._t('refresh'));const refreshIcon=node('ha-icon');refreshIcon.className='refresh-icon';refreshIcon.setAttribute('icon','mdi:refresh');refreshIcon.setAttribute('aria-hidden','true');const refreshLabel=node('span',this._t('refresh'));refreshLabel.className='refresh-label';this._refresh.append(refreshIcon,refreshLabel);toolbar.append(label,this._refresh);
  header.append(toolbar);this._status=node('p');this._status.className='page-status';this._status.setAttribute('role','status');this._status.setAttribute('aria-live','polite');
  this._content=node('div');this.shadowRoot.append(header,this._status,this._content);
  this._say(this._message,this._messageContext,this._messageResult);
  if(this._data)this._renderContent();
 }
 _t(key){return WORDS[this._language||'en'][key]||key;}
 _tf(key,values){return this._t(key).replace(/\{(\w+)\}/g,(_,name)=>String(values[name]));}
 _say(key,context=null,result=null){this._message=key;this._messageContext=context;this._messageResult=result;this._status.textContent=key?(context?this._t(context.action)+' · '+context.target+': ':'')+this._t(key)+(result&&result.state!=='verified'?' '+this._nameFailure(result):''):'';if(key==='empty'){const link=node('a',this._language==='pt'?'Localizações e passos de ligação':'Locations and connection steps');link.href=this._config?.locations_path||'/config/integrations/integration/google_wifi_insights';this._status.append(document.createTextNode(' '),link);}}
 _changeScope(scope){if(this._batch)this._batch.stopRequested=true;this._batch=null;this._selectedNames.clear();this._automaticSettings=this._history=this._accepted=null;this._scope=scope;this._generation++;this._data=null;this._loading=false;this._attempted=false;this._confirmation=null;this._content.replaceChildren();this._say(null);}
 async _call(service,data){const result=await this._hass.callWS({type:'call_service',domain:'google_wifi_insights',service,service_data:data,return_response:true});return result.response;}
 async _load(background=false){
  const network=this._network();if(!this._admin||!network||this._busy)return;
  this._inventory=this._nameInventory();
  const request=++this._generation,scope=this._scope,previousMessage=this._message,previousContext=this._messageContext,previousResult=this._messageResult;this._attempted=true;this._loading=true;if(!background)this._say('loading');this._refresh.disabled=true;
  try{const data=await this._call('get_management',{entity_id:network.entityId});
   if(request!==this._generation||!this._connected)return;
   if(data?.scope!==scope||!Array.isArray(data.points)||!Array.isArray(data.areas)||!Array.isArray(data.name_candidates))throw Error('Invalid management response');
   this._data=data;this._confirmation=null;this._say(this._network()?.unavailable?'unavailable':background?previousMessage:null,background?previousContext:null,background?previousResult:null);this._renderContent();
  }catch{if(request===this._generation)this._say('failed');}
  finally{if(request===this._generation){this._loading=false;this._updateDisabled();}}
 }
 _section(title,hint){const section=node('section');section.append(node('h2',this._t(title)),node('p',this._t(hint)));this._content.append(section);return section;}
 _renderContent(){
  const scroll=[];for(let n=this;n;n=n.parentElement||n.getRootNode()?.host)if(n.scrollTop||n.scrollLeft)scroll.push({n,top:n.scrollTop,left:n.scrollLeft});const page=this.ownerDocument.scrollingElement;if(page)scroll.push({n:page,top:page.scrollTop,left:page.scrollLeft});
  const automaticOpen=this._automaticSettings?.open||false,historyOpen=this._history?.open||false,acceptedOpen=this._accepted?.open||false;
  this._content.replaceChildren();if(!this._data)return;
  const areas=this._section('areas','areaHint'),grid=node('div');grid.className='grid points-grid';areas.append(grid);
  for(const point of this._data.points){
   const card=node('div');card.className='point';card.append(node('h3',point.name));const meta=node('p',point.online===true?this._t('online'):this._t('offline'));meta.className='meta';card.append(meta);
   const label=node('label',this._t('areaLabel')),select=node('select');select.dataset.point=point.id;select.setAttribute('aria-label',this._t('areaLabel')+' · '+point.name);
   for(const area of [{id:'',name:this._t('unmapped')},...this._data.areas]){const option=node('option',area.name);option.value=area.id;select.append(option);}
   const key=this._scope+':'+point.id;select.value=this._drafts.has(key)?this._drafts.get(key):point.area_id||'';
   select.addEventListener('change',()=>this._drafts.set(key,select.value));label.append(select);
   const save=button(this._t('save'),()=>this._saveArea(point,select.value));save.className='primary';save.dataset.write='area';save.dataset.entity=point.entity_id||'';
   card.append(label,save);grid.append(card);
  }
  const following=node('div');following.style.cssText='border-top:1px solid var(--divider-color);margin-top:20px;padding-top:16px';following.append(node('h3',this._t('areaFollowing')),node('p',this._t('areaFollowingHint')));areas.append(following);
  this._areaFollowToggle=this._areaMatchedToggle=null;
  if(this._data.client_area_sync?.supported===true){
   for(const [field,key] of [['_areaFollowToggle','followAreas'],['_areaMatchedToggle','followMatched']]){
    const label=node('label',this._t(key));label.style.cssText='display:flex;align-items:center;gap:10px;margin-top:10px;min-height:44px';
    const input=node('input');input.type='checkbox';input.style.cssText='width:20px;min-height:20px;margin:0;flex-shrink:0';input.setAttribute('aria-label',this._t(key));label.prepend(input);following.append(label);this[field]=input;
   }
   this._areaFollowToggle.checked=this._data.client_area_sync.enabled===true;this._areaMatchedToggle.checked=this._data.client_area_sync.include_matched_devices===true;
   following.append(node('p',this._t('followMatchedHint')));
   const save=button(this._t('saveFollowing'),()=>this._saveClientAreas());save.dataset.write='client-areas';save.dataset.entity=this._data.entity_id||'';save.className='primary';following.append(save);
  }else{const notice=node('p',this._t('areaFollowingUpgrade'));notice.className='notice';following.append(notice);}
  const names=this._section('names','nameHint');
  if(this._data.rename?.editable_names)names.append(node('p',this._t('editableHint')),node('p',this._t('deviceNameHint')));
  this._nameConfirmHost=node('div');names.append(this._nameConfirmHost);
  if(this._data.rename?.writable){
   names.append(node('h3',this._t('manualNames')),node('p',this._t('manualHint')));
   names.append(node('p',this._tf('batchConcurrency',{limit:this._nameConcurrency()})));
   this._concurrencyInput=null;
   if(this._data.rename.concurrency_configurable===true){
    const setting=node('div');setting.className='concurrency-setting';const controls=node('div');controls.className='buttons';
    const label=node('label',this._t('concurrencyLabel')),input=node('input');input.type='number';input.min='1';input.max='10';input.step='1';input.required=true;input.setAttribute('aria-label',this._t('concurrencyLabel'));
    const key=this._scope+':name-concurrency';input.value=this._drafts.has(key)?this._drafts.get(key):this._nameConcurrency();input.addEventListener('input',()=>this._drafts.set(key,input.value));label.append(input);this._concurrencyInput=input;
    const save=button(this._t('concurrencySave'),()=>this._saveNameConcurrency());save.dataset.write='name-concurrency';save.dataset.entity=this._data.entity_id||'';controls.append(label,save);setting.append(controls,node('p',this._t('concurrencyHelp')));names.append(setting);
   }else names.append(node('p',this._t('concurrencyUpgrade')));
   const toolbar=node('div');toolbar.className='buttons name-controls';
   const selectLabel=this._t(this._data.rename.review_acceptance?'selectReviewable':'selectAll'),allLabel=node('label',selectLabel);allLabel.className='select-all';
   this._selectAllNames=node('input');this._selectAllNames.type='checkbox';this._selectAllNames.setAttribute('aria-label',selectLabel);this._selectAllNames.style.cssText='width:20px;min-height:20px';
   this._selectAllNames.addEventListener('change',()=>{this._selectedNames.clear();if(this._selectAllNames.checked)for(const c of this._selectableNames())this._selectedNames.set(c.entity_id,this._nameFingerprint(c));this._nameConfirmHost.replaceChildren();this._updateNameSelection();});allLabel.prepend(this._selectAllNames);
   this._renameSelected=button(this._t('renameSelected'),()=>this._confirmBatch(false));this._renameAll=button(this._t('renameAll'),()=>this._confirmBatch(true));
   toolbar.append(allLabel,this._renameSelected,this._renameAll);this._keepSelected=null;if(this._data.rename.review_acceptance){this._keepSelected=button(this._t('keepSelected'),()=>this._confirmKeepSelected());toolbar.append(this._keepSelected);}names.append(toolbar);
   this._selectionStatus=node('p');this._selectionStatus.setAttribute('role','status');this._selectionStatus.style.margin='0';toolbar.append(this._selectionStatus);
  }else{this._selectAllNames=this._renameSelected=this._renameAll=this._keepSelected=this._selectionStatus=null;}
  this._batchHost=node('div');names.append(this._batchHost);this._renderBatchProgress();
  const automaticSettings=node('details');this._automaticSettings=automaticSettings;automaticSettings.className='automatic-settings';automaticSettings.open=automaticOpen;const automaticSummary=node('summary',this._t('namesStatus'));this._automaticState=node('span');this._automaticState.className='automatic-state';automaticSummary.append(this._automaticState);automaticSettings.append(automaticSummary);const limit=node('p',this._t('nameLimit'));limit.className='notice';automaticSettings.append(limit);
  this._nameStatus=node('p');this._nameStatus.setAttribute('role','status');automaticSettings.append(this._nameStatus);
  this._nameToggle=button(this._t('enableNames'),()=>{
   const settings=this._network()?.nameSync||this._data.rename;
   if(settings?.enabled)this._nameRequest('set_name_sync',{entity_id:this._data.entity_id,enabled:false});
   else this._confirmName('enableNames',this._data.name,()=>this._nameRequest('set_name_sync',{entity_id:this._data.entity_id,enabled:true}));
  });this._nameToggle.dataset.write='name-toggle';this._nameToggle.dataset.entity=this._data.entity_id||'';
  this._nameResume=button(this._t('resumeNames'),()=>this._confirmName('resumeNames',this._data.name,()=>this._nameRequest('set_name_sync',{entity_id:this._data.entity_id,enabled:true})));this._nameResume.dataset.write='name';this._nameResume.dataset.entity=this._data.entity_id||'';
  const guide=node('a',this._t('guide'));guide.href='https://support.google.com/googlehome/answer/6346150';guide.target='_blank';guide.rel='noopener noreferrer';const nameSettings=node('div');nameSettings.className='buttons name-settings-actions';nameSettings.append(this._nameToggle,this._nameResume,guide);automaticSettings.append(nameSettings);
  if(!this._data.name_candidates.length)names.append(node('p',this._t('noNames')));
  const candidates=node('div');candidates.className='grid candidates';names.append(candidates);
  for(const candidate of this._data.name_candidates){
   const row=node('div');row.className='candidate';if(!this._data.rename?.writable)row.append(node('h3',candidate.proposed_name));row.append(node('p',this._t('google')+': '+candidate.google_name));
   if(candidate.manual_review_required||candidate.name_kind==='factory'){const kind=node('p',(candidate.name_kind==='personalized'?this._t('personalizedName')+' · ':'')+this._t(candidate.manual_review_required?'manualReview':'factoryName'));kind.className='name-kind';row.append(kind);}
   if(this._data.rename?.excluded_station_ids?.includes(candidate.station_id))row.append(node('p',this._t('nameExcluded')));
   if(this._data.rename?.writable){
    const label=node('label',candidate.proposed_name);label.style.cssText='display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:12px';
    const check=node('input');check.type='checkbox';check.dataset.nameSelect=candidate.entity_id||'';check.setAttribute('aria-label',this._t('selectDevice')+' · '+candidate.proposed_name);check.style.cssText='width:20px;min-height:20px;margin:0';
    check.addEventListener('change',()=>{if(check.checked)this._selectedNames.set(candidate.entity_id,this._nameFingerprint(this._namePreview(candidate)));else this._selectedNames.delete(candidate.entity_id);this._nameConfirmHost.replaceChildren();this._updateNameSelection();});label.prepend(check);row.prepend(label);
   }
   const meta=node('p',candidate.mac_address);meta.className='meta';row.append(meta);const label=node('label',this._t('proposed')),input=node('input');input.readOnly=this._data.rename?.editable_names!==true;input.value=this._nameTarget(this._namePreview(candidate));input.setAttribute('aria-label',this._t('selectName'));label.append(input);
   const error=node('p');error.className='meta';error.setAttribute('role','status');
   const validate=()=>{const preview=this._namePreview(candidate),valid=this._validName(preview);error.textContent=this._tf('nameLength',{used:this._nameTarget(preview)?.length||0})+(valid?'':' · '+this._t(this._nameValidation(preview)));input.setAttribute('aria-invalid',String(!valid));};validate();
   if(!input.readOnly){input.dataset.nameDraft=candidate.entity_id;input.maxLength=32;input.addEventListener('input',()=>{this._nameDrafts.set(this._nameDraftKey(candidate),{base:this._nameBase(candidate),value:input.value});const preview=this._namePreview(candidate);validate();if(this._selectedNames.has(candidate.entity_id))this._selectedNames.set(candidate.entity_id,this._nameFingerprint(preview));this._nameConfirmHost.replaceChildren();this._updateNameSelection();});}
   const actions=node('div');actions.className='buttons candidate-actions';row.append(label,error,actions);actions.append(button(this._t('copy'),async()=>{
    try{await navigator.clipboard.writeText(this._nameTarget(this._namePreview(candidate)));this._say('copied');}catch{input.focus();input.select();this._say('copyFailed');}
   }));candidates.append(row);
   if(this._data.rename?.writable){
    const apply=button(this._t('applyName'),()=>this._confirmRename(candidate));
    apply.dataset.write='name';apply.dataset.entity=candidate.entity_id||'';apply.dataset.expectedName=candidate.google_name;actions.append(apply);
    if(this._data.rename.review_acceptance){const keep=button(this._t('keepName'),()=>this._confirmReview(candidate,true));keep.dataset.write='name-review';keep.dataset.entity=candidate.entity_id||'';keep.dataset.expectedName=candidate.google_name;actions.append(keep);}
   }
   this._nameDeviceLink(actions,candidate);
  }
  if(this._data.rename?.review_acceptance){const accepted=node('details');this._accepted=accepted;accepted.open=acceptedOpen;accepted.className='name-history';accepted.append(node('summary',this._t('acceptedNames')+' · '+(this._data.accepted_names?.length||0)),node('p',this._t('acceptedHint')));for(const candidate of this._data.accepted_names||[]){const row=node('div');row.className='candidate';row.append(node('strong',candidate.google_name),node('p',candidate.mac_address));const controls=node('div');controls.className='buttons';const review=button(this._t('reviewName'),()=>this._confirmReview(candidate,false));review.dataset.write='name-review';review.dataset.entity=candidate.entity_id||'';review.dataset.expectedName=candidate.google_name;controls.append(review);this._nameDeviceLink(controls,candidate);row.append(controls);accepted.append(row);}names.append(accepted);}
  const history=node('details');this._history=history;history.open=historyOpen;history.className='name-history';history.append(node('summary',this._t('recentNames')));names.append(history);
  const records=this._data.rename?.history||[],latestByClient=new Map(records.map(r=>[r.station_id,r.request_id]));
  for(const record of [...records].reverse()){
   const row=node('div');row.className='candidate';row.append(node('strong',record.old_name+' → '+(record.observed_name||record.new_name)),node('p',this._t(record.state)));
   if(['rejected','unconfirmed','cancelled'].includes(record.state))row.append(node('p',this._nameFailure(record)));
   const service=record.state==='unconfirmed'?'verify_name':record.state==='verified'&&record.kind==='rename'&&latestByClient.get(record.station_id)===record.request_id?'undo_name':null;
   if(service){const key=service==='undo_name'?'undoName':'verifyName',run=()=>this._nameRequest(service,{entity_id:this._data.entity_id,request_id:record.request_id});const b=button(this._t(key),()=>service==='undo_name'?this._confirmName(key,record.new_name+' → '+record.old_name,run):run());b.dataset.write='name';b.dataset.entity=this._data.entity_id||'';row.append(b);}
   history.append(row);
  }
  names.append(automaticSettings);const actions=this._section('actions','actionHint');this._confirmHost=node('div');actions.append(this._confirmHost);
  const targets=node('div');targets.className='grid';actions.append(targets);
  this._feedbackNodes=[];
  for(const target of [{id:this._data.network_id,name:this._data.name,entity_id:this._data.entity_id,kind:'network'},...this._data.points.map(p=>({...p,kind:'point'}))]){
   const card=node('div');card.className='action-target';card.append(node('h3',target.name));const buttons=node('div');buttons.className='buttons';card.append(buttons);
   const keys=target.kind==='network'?['test_internet','restart_network']:['test_local','test_clients',...(!target.is_root?['test_mesh']:[]),'restart_point'];
   for(const action of keys){const b=button(this._t(action),()=>this._confirm(target,action));if(action.startsWith('restart'))b.className='danger';b.dataset.action=action;b.dataset.target=target.id;b.dataset.write='action';b.dataset.entity=target.entity_id||'';buttons.append(b);}
   const feedback=node('p');feedback.className='feedback';feedback.setAttribute('role','status');card.append(feedback);this._feedbackNodes.push({target,node:feedback});targets.append(card);
  }
  this._updateFeedback();this._updateDisabled();
  for(const {n,top,left}of scroll)if(n.isConnected){n.scrollTop=top;n.scrollLeft=left;}
 }
 _updateDisabled(){
  const network=this._network(),disabled=this._busy||!this._admin||!network||network.unavailable||this._loading;
  this._refresh.disabled=Boolean(this._busy||this._loading||!this._admin||!network);this._selector.disabled=Boolean(this._busy||!this._admin);
  for(const b of this._content.querySelectorAll('button[data-write]')){
   const target=b.dataset.target===this._data?.network_id?network:network?.points.find(p=>p.id===b.dataset.target),operation=target?.operation;
   const pending=operation?.action===b.dataset.action&&['queued','sending','accepted','running'].includes(operation?.phase);
   const mayDisableNames=b.dataset.write==='name-toggle'&&(network?.nameSync||this._data?.rename)?.enabled;
   const localAreaSetting=['client-areas','name-concurrency','name-review'].includes(b.dataset.write);
   const googleName=this._hass?.states[b.dataset.entity]?.attributes?.google_name;
   const changed=b.dataset.expectedName!==undefined&&googleName!==b.dataset.expectedName&&!(b.dataset.write==='name-review'&&googleName===undefined);
   b.disabled=Boolean((disabled&&!mayDisableNames&&!localAreaSetting)||this._busy||!this._admin||!b.dataset.entity||pending||changed);
  }
  for(const select of this._content.querySelectorAll('select'))select.disabled=Boolean(disabled);
  for(const input of [this._areaFollowToggle,this._areaMatchedToggle,this._concurrencyInput])if(input)input.disabled=Boolean(this._busy||this._loading||!this._admin);
  for(const input of this._content.querySelectorAll('input[data-name-draft]'))input.disabled=Boolean(disabled);
  this._updateNameSelection();
 }
 _nameBase(c){return JSON.stringify([c.station_id,c.entity_id,c.google_name,c.mac_address,c.proposed_name,!!c.manual_review_required]);}
 _nameDraftKey(c){return this._scope+':'+c.station_id;}
 _nameTarget(c){return c.new_name??c.proposed_name;}
 _namePreview(c){const draft=this._nameDrafts.get(this._nameDraftKey(c));return this._data?.rename?.editable_names&&draft?.base===this._nameBase(c)?{...c,new_name:draft.value.trim()}:{...c};}
 _validName(c){return this._nameValidation(c)===null;}
 _nameValidation(c){const value=this._nameTarget(c);return typeof value!=='string'||value.length<1||/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value)?'invalidName':value.length>32?'nameTooLong':value===c.google_name?'keepInstead':null;}
 _nameFailure(record){
  const reason=record.failure?.reason,keys={name_too_long:'nameTooLong',invalid_argument:'nameFailureInvalid',permission_denied:'nameFailurePermission',authentication_rejected:'nameFailureAuth',invalid_auth:'nameFailureAuth',google_challenge:'nameFailureAuth',client_not_found:'nameFailureNotFound',conflict:'nameFailureConflict',rate_limited:'nameFailureRate',google_unavailable:'nameFailureUnavailable',readback_unavailable:'nameFailureReadback',readback_mismatch:'nameFailureMismatch',response_mismatch:'nameFailureResponse',delivery_unconfirmed:'nameFailureDelivery',request_rejected:'nameFailureRejected',identity_changed:'nameFailureIdentity',client_disconnected:'nameFailureOffline',pending_verification:'nameFailurePending',preflight_unverified:'nameFailurePreflight'};
  const key=record.state==='cancelled'?'nameFailureCancelled':keys[reason]||(record.state==='rejected'?'nameFailureOld':'nameFailureDelivery');
  const codes=[],status=record.failure?.http_status,provider=record.failure?.provider_status;
  if(Number.isInteger(status)&&status>=400&&status<=599)codes.push('HTTP '+status);
  if(['INVALID_ARGUMENT','UNAUTHENTICATED','PERMISSION_DENIED','NOT_FOUND','ALREADY_EXISTS','FAILED_PRECONDITION','ABORTED','OUT_OF_RANGE','RESOURCE_EXHAUSTED','UNAVAILABLE','INTERNAL','DEADLINE_EXCEEDED','UNKNOWN'].includes(provider))codes.push(provider);
  const over=typeof record.new_name==='string'&&record.new_name.length>32&&key!=='nameTooLong';
  return this._t(key)+(codes.length?' ('+codes.join(' · ')+')':'')+(over?' '+this._t('nameTooLong'):'');
 }
 _nameRequestFailure(error){const text=typeof error?.message==='string'?error.message:'';return {reason:/name or.*MAC changed|MAC match changed|draft.*changed/i.test(text)?'identity_changed':/must be connected/i.test(text)?'client_disconnected':/Verify the unconfirmed/i.test(text)?'pending_verification':/no rename was sent/i.test(text)?'preflight_unverified':'delivery_unconfirmed'};}
 _nameFingerprint(c){return JSON.stringify([this._nameBase(c),this._nameTarget(c)]);}
 _nameDeviceLink(host,c){if(/^[a-f0-9]{32}$/.test(c.gwi_device_id||'')){const a=node('a',this._t('openNameDevice'));a.href='/config/devices/device/'+c.gwi_device_id;host.append(a);}}
 _confirmReview(candidate,accepted){const frozen={...candidate};this._confirmName(accepted?'keepName':'reviewName',frozen.google_name,()=>this._nameRequest('set_name_review',{entity_id:frozen.entity_id,expected_google_name:frozen.google_name,expected_mac:frozen.mac_address,accepted},frozen));}
 _renamePayload(c,approved=false){
  if(c.manual_review_required&&!approved)throw Error('Explicit manual name approval required');
  return {entity_id:c.entity_id,expected_google_name:c.google_name,expected_mac:c.mac_address,expected_ha_name:c.proposed_name,...(c.new_name!==undefined&&c.new_name!==c.proposed_name?{new_name:c.new_name}:{}),...(c.manual_review_required?{allow_personalized:true}:{})};
 }
 _confirmRename(candidate){const frozen=this._namePreview(candidate);if(!this._validName(frozen)){this._say(this._nameValidation(frozen));return;}this._confirmName('applyName',frozen.google_name+' → '+this._nameTarget(frozen),approved=>this._nameRequest('rename_client',this._renamePayload(frozen,approved)),[],frozen.manual_review_required===true);}
 _nameConcurrency(){const value=this._data?.rename?.max_concurrent;return Number.isInteger(value)&&value>=1&&value<=10?value:1;}
 _eligibleNames(){
  if(!this._data?.rename?.writable)return [];
  const pending=new Set((this._data.rename.history||[]).filter(r=>r.state==='unconfirmed').map(r=>r.station_id));
  return this._data.name_candidates.map(c=>this._namePreview(c)).filter(c=>this._validName(c)&&!pending.has(c.station_id)&&c.entity_id&&this._hass?.states[c.entity_id]?.state!=='unavailable'&&this._hass?.states[c.entity_id]?.attributes?.google_name===c.google_name);
 }
 _reviewableNames(){
  if(this._data?.rename?.review_acceptance!==true)return [];
  const pending=new Set((this._data.rename.history||[]).filter(r=>r.state==='unconfirmed').map(r=>r.station_id));
  return this._data.name_candidates.map(c=>this._namePreview(c)).filter(c=>{const name=this._hass?.states[c.entity_id]?.attributes?.google_name;return c.entity_id&&c.station_id&&c.mac_address&&!pending.has(c.station_id)&&(name===undefined||name===c.google_name);});
 }
 _selectableNames(){return this._data?.rename?.review_acceptance?this._reviewableNames():this._eligibleNames();}
 _updateNameSelection(){
  const candidates=this._selectableNames(),byId=new Map(candidates.map(c=>[c.entity_id,c])),renameable=this._eligibleNames();
  for(const [id,fingerprint] of this._selectedNames)if(!byId.has(id)||this._nameFingerprint(byId.get(id))!==fingerprint)this._selectedNames.delete(id);
  const localDisabled=this._busy||this._loading||!this._admin||!this._network(),disabled=localDisabled||this._network()?.unavailable;
  const selectionDisabled=this._data?.rename?.review_acceptance?localDisabled:disabled;
  for(const check of this._content.querySelectorAll('input[data-name-select]')){check.checked=this._selectedNames.has(check.dataset.nameSelect);check.disabled=Boolean(selectionDisabled||!byId.has(check.dataset.nameSelect));}
  if(!this._selectAllNames)return;
  const count=this._selectedNames.size;
  this._selectAllNames.checked=candidates.length>0&&count===candidates.length;this._selectAllNames.indeterminate=count>0&&count<candidates.length;this._selectAllNames.disabled=Boolean(selectionDisabled||!candidates.length);
  this._renameSelected.disabled=Boolean(disabled||!count||[...this._selectedNames.keys()].some(id=>!renameable.some(c=>c.entity_id===id)));this._renameAll.disabled=Boolean(disabled||!renameable.length);
  if(this._keepSelected)this._keepSelected.disabled=Boolean(localDisabled||!count);
  this._selectionStatus.textContent=this._tf(this._data?.rename?.review_acceptance?'reviewSelection':'selectionCount',{selected:count,eligible:candidates.length,renameable:renameable.length});
 }
 _confirmKeepSelected(){
  if(this._busy||!this._admin)return;
  const preview=this._reviewableNames().filter(c=>this._selectedNames.has(c.entity_id)).map(c=>({...c}));
  if(!preview.length)return;
  const scope=this._scope,generation=this._generation;
  this._confirmName('keepSelected',this._tf('batchDevices',{count:preview.length}),()=>this._runNameBatch(preview,scope,generation,false,'keep'),preview);
 }
 _confirmBatch(all){
  if(this._busy||!this._admin||this._network()?.unavailable)return;
  const preview=this._eligibleNames().filter(c=>all||this._selectedNames.has(c.entity_id)).map(c=>({...c,manual_review_required:!!c.manual_review_required}));
  if(!preview.length)return;
  const scope=this._scope,generation=this._generation;
  this._confirmName(all?'renameAll':'renameSelected',preview.length===1?(this._language==='pt'?'1 dispositivo':'1 device'):this._tf('batchDevices',{count:preview.length}),approved=>this._runNameBatch(preview,scope,generation,approved),preview);
 }
 _confirmName(label,target,run,preview=[],requiresManual=false){
  if(this._busy||!this._admin||this._network()?.unavailable&&!['keepName','reviewName','keepSelected'].includes(label))return;
  const keeping=label==='keepSelected';
  this._nameConfirmHost.replaceChildren();const box=node('div');box.className='confirmation';box.append(node('strong',this._t(label)+' · '+(target===this._data.name?'':target+' · ')+this._data.name),node('p',this._t(keeping?'keepBatchHint':label==='keepName'?'keepConfirm':label==='reviewName'?'reviewConfirm':label==='undoName'?'nameUndoConfirm':['enableNames','resumeNames'].includes(label)?'autoNameConfirm':'nameConfirm')));
  if(preview.length){if(!keeping)box.append(node('p',this._tf('batchHint',{limit:this._nameConcurrency()})));const list=node('ul');list.style.cssText='max-height:220px;overflow:auto;padding-inline-start:24px';for(const c of preview)list.append(node('li',(keeping?c.google_name:c.google_name+' → '+this._nameTarget(c))+' · '+c.mac_address));box.append(list);}
  requiresManual||=!keeping&&preview.some(c=>c.manual_review_required);
  let consent;
  const confirm=button(this._t('confirm'),()=>{if(requiresManual&&!consent?.checked)return;this._nameConfirmHost.replaceChildren();run(!!consent?.checked);});confirm.className='primary';
  if(requiresManual){box.append(node('p',this._t('overrideHint')));const label=node('label',this._t('overrideConsent'));label.className='override-consent';consent=node('input');consent.type='checkbox';consent.setAttribute('aria-label',this._t('overrideConsent'));consent.addEventListener('change',()=>{confirm.disabled=!consent.checked;});label.prepend(consent);box.append(label);confirm.disabled=true;}
  const controls=node('div');controls.className='buttons';controls.append(confirm,button(this._t('cancel'),()=>this._nameConfirmHost.replaceChildren()));box.append(controls);this._nameConfirmHost.append(box);(consent||confirm).focus();
 }
 _renderBatchProgress(){
  if(!this._batchHost)return;this._batchHost.replaceChildren();const batch=this._batch;if(!batch||batch.scope!==this._scope)return;
  const keeping=batch.mode==='keep',box=node('div');box.className='notice';const done=batch.results.length,verified=batch.results.filter(r=>r.state==='verified').length,kept=batch.results.filter(r=>r.state==='kept').length,skipped=batch.results.filter(r=>r.state==='skipped').length;
  const active=batch.active.size,review=batch.results.filter(r=>!['verified','kept','skipped'].includes(r.state)).length;
  const status=node('p',batch.running?(batch.stopRequested?this._tf(keeping?'keepBatchStopping':'batchStopping',{active}):this._tf(keeping?'keepBatchWorking':'batchWorking',{active,done,total:batch.total})):keeping?(batch.stopped?this._t('keepBatchStopped'):this._tf('keepBatchComplete',{kept})):this._t(batch.stopped?'batchStopped':'batchComplete'));
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');box.append(status,node('p',this._tf(keeping?'keepBatchSummary':'batchSummary',{verified,kept,skipped,active,review,remaining:batch.total-done-active})));
  for(const name of batch.active.values())box.append(node('p',name+' · '+this._t(keeping?'savingReview':'sendingName')));
  if(batch.refreshFailed)box.append(node('p',this._t('batchRefreshFailed')));
  const progress=node('progress');progress.max=batch.total;progress.value=done;progress.setAttribute('aria-label',this._t(keeping?'keepProgress':'batchProgress'));progress.style.width='100%';box.append(progress);
  if(batch.results.length){const list=node('ul');list.style.cssText='max-height:300px;overflow:auto;padding-inline-start:24px';for(const r of [...batch.results].sort((a,b)=>a.index-b.index)){const item=node('li',r.name+' · '+this._t(r.state));if(!['verified','kept','skipped'].includes(r.state))item.append(node('p',keeping?this._t('keepUnconfirmed'):this._nameFailure({...r,new_name:r.name})));list.append(item);}box.append(list);}
  if(batch.running){const stop=button(this._t(keeping?'keepStop':'stopBatch'),()=>{batch.stopRequested=true;this._renderBatchProgress();});stop.disabled=batch.stopRequested;box.append(stop);}
  this._batchHost.append(box);
 }
 async _runNameBatch(preview,scope,generation,overrideApproved=false,mode='rename'){
  if(!['rename','keep'].includes(mode))return;
  const keeping=mode==='keep',target=c=>keeping?c.google_name:this._nameTarget(c);
  const sameView=()=>this._connected&&this._scope===scope&&this._generation===generation&&this._admin;
  const current=()=>sameView()&&Boolean(this._network())&&(keeping||!this._network().unavailable);
  if(this._busy||!current()||keeping&&this._data?.rename?.review_acceptance!==true||!keeping&&preview.some(c=>c.manual_review_required)&&!overrideApproved)return;
  const batch={scope,mode,total:preview.length,results:[],active:new Map(),limit:this._nameConcurrency(),running:true,stopRequested:false,stopped:false};this._batch=batch;this._busy=true;this._say(null);this._updateDisabled();
  const run=async(candidate,index)=>{
   batch.active.set(candidate.entity_id,target(candidate));this._renderBatchProgress();
   let result='unconfirmed',failure={reason:'response_mismatch'};
   try{
    const data=await this._call(keeping?'set_name_review':'rename_client',keeping?{entity_id:candidate.entity_id,expected_google_name:candidate.google_name,expected_mac:candidate.mac_address,accepted:true}:this._renamePayload(candidate,overrideApproved));
    if(data?.scope!==scope||!Array.isArray(data.name_candidates))throw Error('Wrong network response');
    const record=data.name_result;
    const identity=record?.station_id===candidate.station_id&&record.mac_address===candidate.mac_address;
    const matching=identity&&(keeping?record.google_name===candidate.google_name&&record.state==='accepted'&&data.accepted_names?.some(c=>c.station_id===candidate.station_id&&c.mac_address===candidate.mac_address&&c.google_name===candidate.google_name):record.new_name===this._nameTarget(candidate)&&record.kind==='rename'&&record.automatic===false);
    result=keeping?(matching?'kept':'unconfirmed'):matching&&['verified','rejected','cancelled'].includes(record.state)?record.state:'unconfirmed';
    failure=matching?record.failure:failure;
   }catch(error){result='unconfirmed';failure=this._nameRequestFailure(error);}
   finally{
    batch.active.delete(candidate.entity_id);batch.results.push({index,name:target(candidate),state:result,failure});
    if(sameView())this._selectedNames.delete(candidate.entity_id);
    if(result!==(keeping?'kept':'verified')){batch.stopped=true;batch.stopRequested=true;}
    if(this._batch===batch&&sameView())this._renderBatchProgress();
   }
  };
  let index=0;
  try{
   while(index<preview.length&&!batch.stopRequested&&current()){
    const wave=[];
    while(index<preview.length&&wave.length<batch.limit&&!batch.stopRequested&&current()){
     const position=index++,candidate=preview[position],eligible=(keeping?this._reviewableNames():this._eligibleNames()).find(c=>c.entity_id===candidate.entity_id);
     if(!eligible||this._nameFingerprint(eligible)!==this._nameFingerprint(candidate)){batch.results.push({index:position,name:target(candidate),state:'skipped'});this._selectedNames.delete(candidate.entity_id);continue;}
     wave.push(run(candidate,position));
    }
    this._renderBatchProgress();await Promise.allSettled(wave);
    // Concurrent service responses can arrive out of order. Refresh the cached
    // view once after the group drains instead of merging stale snapshots.
    if(sameView()){
     try{
      const data=await this._call('get_management',{entity_id:this._network().entityId});
      if(!sameView())break;
      if(data?.scope!==scope||!Array.isArray(data.name_candidates)||!Array.isArray(data.points)||!Array.isArray(data.areas))throw Error('Wrong management response');
      this._data=data;
     }catch{batch.refreshFailed=true;batch.stopped=true;batch.stopRequested=true;}
    }
   }
  }finally{
   batch.running=false;batch.stopped||=batch.results.length<batch.total;this._busy=false;
   if(sameView()){this._renderContent();this._updateDisabled();}else if(this._connected)this._update();
  }
 }
 async _nameRequest(service,payload,preview=null){
  if(this._busy||!this._admin||this._network()?.unavailable&&!(service==='set_name_sync'&&!payload.enabled)&&service!=='set_name_review')return;
  const generation=this._generation,scope=this._scope;this._busy=true;this._say('sending');this._updateDisabled();
  try{const data=await this._call(service,payload);if(generation!==this._generation||!this._connected)return;if(data?.scope!==scope)throw Error('Wrong network');
   const record=data.name_result,state=record?.state;
   if(service==='set_name_review'){const accepted=data.accepted_names?.some(c=>c.station_id===preview?.station_id&&c.mac_address===payload.expected_mac&&c.google_name===payload.expected_google_name);if(record?.station_id!==preview?.station_id||record?.mac_address!==payload.expected_mac||record?.google_name!==payload.expected_google_name||state!==(payload.accepted?'accepted':'review')||accepted!==payload.accepted)throw Error('Review decision was not confirmed');}
   if(service==='rename_client'&&payload.new_name!==undefined&&record?.state==='verified'&&(record?.new_name!==payload.new_name||record?.mac_address!==payload.expected_mac))throw Error('Custom name was not verified');
   this._data=data;this._inventory=this._nameInventory();if(state==='verified')this._nameDrafts.delete(scope+':'+record.station_id);this._say(service==='set_name_review'?(payload.accepted?'reviewAccepted':'reviewRestored'):service==='set_name_sync'?(payload.enabled?'namesEnabled':'namesDisabled'):state==='verified'?'nameSaved':state==='rejected'?'nameRejected':'nameUnconfirmed',null,['rejected','unconfirmed','cancelled'].includes(state)?record:null);this._renderContent();}
  catch(error){if(generation===this._generation)this._say('actionFailed',null,{state:'unconfirmed',failure:this._nameRequestFailure(error)});}
  finally{this._busy=false;this._updateDisabled();}
 }
 async _saveNameConcurrency(){
  if(this._busy||!this._admin||this._data?.rename?.concurrency_configurable!==true)return;
  const limit=Number(this._concurrencyInput.value);
  if(!Number.isInteger(limit)||limit<1||limit>10){this._say('concurrencyInvalid');this._concurrencyInput.reportValidity();return;}
  const generation=this._generation,scope=this._scope;
  this._busy=true;this._updateDisabled();
  try{const data=await this._call('set_name_concurrency',{entity_id:this._data.entity_id,max_concurrent:limit});
   if(generation!==this._generation||!this._connected)return;
   if(data?.scope!==scope||data.rename?.max_concurrent!==limit)throw Error('Wrong network or limit');
   this._drafts.delete(scope+':name-concurrency');this._data=data;this._say('concurrencySaved');this._renderContent();
  }catch{if(generation===this._generation)this._say('concurrencyFailed');}
  finally{this._busy=false;if(this._connected)this._update();else this._updateDisabled();}
 }
 async _saveClientAreas(){
  if(this._busy||!this._admin||!this._data?.client_area_sync?.supported)return;
  const generation=this._generation,scope=this._scope;
  const payload={entity_id:this._data.entity_id,enabled:this._areaFollowToggle.checked,include_matched_devices:this._areaMatchedToggle.checked};
  this._busy=true;this._updateDisabled();
  try{const data=await this._call('set_client_area_sync',payload);
   if(generation!==this._generation||!this._connected)return;
   if(data?.scope!==scope||data.client_area_sync?.supported!==true)throw Error('Wrong network or unsupported response');
   this._data=data;this._say('areaFollowingSaved');this._renderContent();
  }catch{if(generation===this._generation)this._say('areaFollowingFailed');}
  finally{this._busy=false;if(this._connected)this._update();else this._updateDisabled();}
 }
 async _saveArea(point,area_id){
  if(this._busy||!this._admin||this._network()?.unavailable||!point.entity_id)return;
  this._busy=true;const generation=this._generation,scope=this._scope;this._updateDisabled();
  try{const data=await this._call('set_point_area',{entity_id:point.entity_id,area_id:area_id||null});
   if(generation!==this._generation||!this._connected)return;
   if(data?.scope!==scope)throw Error('Wrong network');
   this._drafts.delete(scope+':'+point.id);this._data=data;this._say('saved');this._renderContent();
  }catch{if(generation===this._generation)this._say('failed');}
  finally{this._busy=false;this._updateDisabled();}
 }
 _confirm(target,action){
  if(this._busy||!this._admin||this._network()?.unavailable||!target.entity_id)return;
  this._confirmation={target,action};this._confirmHost.replaceChildren();const box=node('div');box.className='confirmation';box.setAttribute('role','group');
  box.append(node('strong',this._t(action)+' · '+target.name+' · '+this._data.name),node('p',this._t('confirmHint')));
  const confirm=button(this._t('confirm'),()=>this._execute()),cancel=button(this._t('cancel'),()=>{this._confirmation=null;this._confirmHost.replaceChildren();});confirm.className='primary';
  if(action.startsWith('restart'))confirm.className='danger';const controls=node('div');controls.className='buttons';controls.append(confirm,cancel);box.append(controls);this._confirmHost.append(box);confirm.focus();
 }
 async _execute(){
  const request=this._confirmation;if(!request||this._busy||!this._admin||this._network()?.unavailable)return;
  const context={action:request.action,target:request.target.name};
  this._confirmation=null;this._confirmHost.replaceChildren();this._busy=true;this._say('sending',context);this._updateDisabled();const generation=this._generation;
  try{const result=await this._call('google_action',{entity_id:request.target.entity_id,action:request.action});
   if(generation!==this._generation||!this._connected)return;
   this._say(result?.state==='DONE'?'completed':['CREATED','RUNNING','PENDING','QUEUED'].includes(result?.state)?'accepted':'unconfirmed',context);
  }catch{if(generation===this._generation)this._say('actionFailed',context);}
  finally{this._busy=false;this._updateDisabled();}
 }
 _updateFeedback(){
  const network=this._network();
  const names=network?.nameSync||this._data?.rename;
  if(this._automaticState&&names)this._automaticState.textContent=this._t(names.enabled?(names.paused_reason?'paused':'enabled'):'disabled');
  if(this._nameStatus&&names){this._nameStatus.textContent=this._t('namesStatus')+': '+this._t(names.enabled?(names.paused_reason?'paused':'enabled'):'disabled')+' · '+this._t('renamedCount')+': '+(names.verified_count||0)+' · '+this._t('pendingCount')+': '+(names.unconfirmed_count||0)+'. '+this._t('refreshNames');this._nameToggle.textContent=this._t(names.enabled?'disableNames':'enableNames');this._nameResume.hidden=!names.paused_reason||!names.enabled;}
  for(const item of this._feedbackNodes||[]){
   const target=item.target.kind==='network'?network:network?.points.find(p=>p.id===item.target.id);
   const feedback=operationFeedback(target?.operation,this._language);
   const at=feedback?.at?new Date(feedback.at).toLocaleString(this._language,{timeZone:this._hass?.config?.time_zone}):'';
   item.node.textContent=feedback?this._t('latest')+': '+feedback.actionLabel+' · '+item.target.name+' · '+feedback.label+(at?' · '+at:'')+'\n'+feedback.note:'';
  }
 }
}
if(!customElements.get('google-wifi-management'))customElements.define('google-wifi-management',GwiManagement);
