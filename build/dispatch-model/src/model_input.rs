// Bootstrap only. The kernel replaces this function with compiler.modelInput.
#[inline(never)]
unsafe fn model_input(source:i32,service:i32,arg:i32)->R<i32>{
    let out=json_new_obj();
    st(out,"kind","document");
    let models = g(source, "models");
    if eq(arg,"workspaceCounts") && eq(service,"workspace.inventory"){
        let counts=json_new_obj();
        for (file,field,key) in [("/mcp-manifest.json","machineJourneys","machineJourneysCount"),("/artifacts/uorc-rule-table-v1.json","ranks","rankCount")] {
            let entries=g(g(models,file),field);
            if json_type(entries)!=4 {return Err("INVALID_WORKSPACE_INVENTORY");}
            json_set(counts,s(key),json_from_i32(val_len(entries) as i32));
        }
        put(out,"value",counts);
    } else if eq(arg,"mcpInitialize") && eq(service,"mcp.initialize"){
        let template=g(g(models,"/mcp-manifest.json"),"initialize");
        if json_type(template)!=5 {return Err("INVALID_MCP_INITIALIZE");}
        put(out,"value",template);
    } else if eq(service,"resource.resolve") && (eq(arg,"operatingContext") || eq(arg,"publicContracts") || eq(arg,"profileSources")) {
        if eq(arg,"operatingContext"){st(out,"kind","context");return Ok(out);}
        if eq(arg,"publicContracts"){st(out,"kind","contracts");return Ok(out);}
        let value={
            let policy=g(g(source,"runtime"),"agentContext");
            let names=list(policy,"profileSources")?;
            if !eq(g(policy,"fallback"),"anonymous") || val_len(names)!=3 ||
                !includes(names,s("certificate")) || !includes(names,s("sovereign")) || !includes(names,s("federated")) {
                return Err("INVALID_PRINCIPAL_RESOLUTION");
            }
            names
        };
        put(out,"value",value);
    } else if eq(arg,"appExports") && eq(service,"app.compile") {
        st(out,"kind","exports");
    } else if eq(arg, "prismIndex") {
        put(out,"value",g(g(models, "/mcp-snapshot.json"), "prisms"));
    } else if eq(arg, "flowControl") {
        let flow = g(models, "/artifacts/flow-control-model.json");
        let policy = g(flow, "backpressurePolicy");
        let low = num(g(policy, "minCredits"))?;
        let high = num(g(policy, "maxCredits"))?;
        let start = num(g(policy, "initialCredits"))?;
        if low == 0
            || low > start
            || start > high
            || high > 128
            || num(g(policy, "defaultRetryAfterSec"))? == 0
            || num(g(policy, "defaultRetryAfterSec"))?
                > num(g(policy, "deadlineBudgetMs"))? / 1000
            || !eq(
                json_stringify(g(policy, "honorRfc9110RetryAfter"), 0),
                "true",
            )
            || num(g(policy, "additiveIncrease"))? != 1
            || !eq(
                json_stringify(g(policy, "multiplicativeDecreaseFactor"), 0),
                "0.5",
            )
            || !(1..=128).contains(&num(g(policy, "circuitBreakerFailureThreshold"))?)
            || !eq(g(flow, "initialState"), "Queued")
        {
            return Err("INVALID_FLOW_CREDIT_POLICY");
        }
        put(out,"value",flow);
    } else if eq(arg, "operationVocabulary") || eq(arg, "mandatoryFacets") {
        let schema = g(g(models, "/mcp-manifest.json"), "graphqlSchema");
        let entries = json_get(schema, arg);
        if json_type(entries) != 4 || val_len(entries) == 0 {
            return Err("MISSING_GRAPH_CONTRACT");
        }
        put(out,"value",entries);
    } else if eq(arg, "validatorBindings") || eq(arg, "standardIds") {
        let entries = list(g(models, CATALOG), "standards")?;
        let pins = json_new_obj();
        for i in 0..val_len(entries) {
            let entry = json_at(entries, i);
            let id = g(entry, "id");
            if !safe_key(id) || json_get(pins, id) != 0 {
                return Err("INVALID_STANDARD_ID");
            }
            let record = json_new_obj();
            for key in ["validatorPackage", "validatorKind", "validatorIntegrity"] {
                let value = g(entry, key);
                if key == "validatorIntegrity"
                    && eq(g(entry, "validatorKind"), "w3c-wasm-portable-no-sign-ext")
                {
                    continue;
                }
                if !safe_key(value) {
                    return Err("MISSING_VALIDATOR_BINDING");
                }
                put(record, key, value);
            }
            json_set(pins, id, record);
        }
        if val_len(entries) == 0 {
            return Err("EMPTY_STANDARDS_CATALOG");
        }
        put(out,"value",
            if eq(arg, "standardIds") {
                json_keys(pins)
            } else {
                pins
            });
    } else if eq(arg, "closureGates") {
        let count = g(
            g(models, "/artifacts/agent-operating-context.json"),
            "closureGates",
        );
        st(out,"kind","number");int(out,"value",num(count)? as usize);
    } else if eq(arg, "parentRevision") {
        st(out,"kind","text");put(out,"value",g(source, "parentRevision"));
    } else if eq(arg, "specVersion") {
        st(out,"kind","text");put(out,"value",g(source, "version"));
    } else if eq(arg, "identityKeys") {
        put(out,"value",g(g(source,"graph"),"identityKeys"));
    } else if eq(arg, "identityIssuer") {
        put(out,"value",g(g(source, "runtime"), "issuer"));
    } else if eq(arg, "kernelVersion") {
        st(out,"kind","text");put(out,"value",g(g(models, EDGE), "admissionKernelVersion"));
    } else if [
        "selfClientMetadata",
        "protectedResourceMetadata",
        "authorizationServerMetadata",
        "openidConfiguration",
        "jwks",
    ]
    .iter()
    .any(|k| eq(arg, k))
    {
        let doc = json_get(g(models, "/artifacts/oauth-protocol-model.json"), arg);
        if json_type(doc) != 5 {
            return Err("MISSING_PROTOCOL_DEFINITION");
        }
        put(out,"value",doc);
    } else {
        return Err("UNKNOWN_PROJECTION_MODEL");
    }
    Ok(out)
}
