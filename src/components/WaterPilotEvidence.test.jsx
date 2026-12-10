import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import WaterPilotEvidence from "./WaterPilotEvidence";
import SponsorReviewReport, { printableSponsorReport } from "./SponsorReviewReport";
const cell = (key, count, rate) => ({key,label:key.replaceAll('_',' '),state:'measured',count,rate});
const arm = (key, count, amount) => ({key,label:key,households:20,readiness:{state:'measured',count,rate:count*5},evidence:[cell('evidenced',10,50),cell('homeowner_reported',5,25),cell('needs_help',5,25)],helpReasons:[cell('none',10,50),cell('cannot_locate',5,25),cell('needs_professional',5,25)],deliveryCost:{state:'measured',currency:'GBP',amount}});
const pilot = {version:'water-readiness-v1',state:'available',synthetic:true,label:'Synthetic escape-of-water pilot',observationMonth:'2026-10',unit:'distinct eligible households',arms:[arm('guided',15,900),arm('usual',10,400)],comparison:{state:'measured',readinessDifferencePercentagePoints:25,uncertainty95:{lower:-4.5,upper:54.5},additionalReadyHouseholds:5,incrementalDeliveryCost:{currency:'GBP',amount:500},costPerAdditionalReadyHousehold:{currency:'GBP',amount:100}},decision:{key:'bounded_test',title:'Run a further bounded test, not broad rollout.',reason:'Uncertainty includes no difference.',nextCohortMaximum:100,conditions:['Agree the success target before starting.']},limitations:['Preparedness is synthetic and does not establish claims reduction.']};
const report = data => ({state:'available',programme:{name:'Synthetic water programme'},month:'2026-10',partitions:[{state:'available',campaign:{id:59,name:'Water readiness'},waterPilot:data}]});
test('renders supplied preparedness, help, comparator and economics with bounded decision first',()=>{
 const {container}=render(<WaterPilotEvidence pilot={pilot}/>);
 expect(screen.getByText(pilot.decision.title)).toBeInTheDocument();
 expect(container.querySelector('[aria-label="Proposed water pilot decision"]').compareDocumentPosition(screen.getByRole('table')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(screen.getByText('15 of 20 (75%)')).toBeInTheDocument();
 expect(screen.getByText(/Observed preparedness difference/)).toHaveTextContent('25 percentage points. 95% uncertainty interval: -4.5 to 54.5');
 expect(screen.getByText(/Observed additional prepared households/)).toHaveTextContent('5. Incremental delivery cost: £500.00. Cost per additional prepared household: £100.00');
 expect(screen.getByText(/Proposed next cohort/)).toHaveTextContent('up to 100 households');
 expect(screen.getByText(/does not establish a causal effect/)).toBeInTheDocument();
});
test.each(['suppressed','no_data'])('hides all malformed embedded counts for top-level %s',state=>{
 const {container}=render(<WaterPilotEvidence pilot={{...pilot,state,arms:[{...pilot.arms[0],households:93751}],comparison:{...pilot.comparison,additionalReadyHouseholds:93751},decision:{...pilot.decision,nextCohortMaximum:93751}}}/>);
 expect(container).not.toHaveTextContent('93751'); expect(container.querySelector('table')).toBeNull(); expect(container).not.toHaveTextContent('Run a further');
});
test('does not disclose protected cells or comparison figures even when numbers are present',()=>{
 const protectedPilot={...pilot,arms:[{...pilot.arms[0],readiness:{state:'suppressed',count:93751,rate:93751}},pilot.arms[1]],comparison:{state:'suppressed',additionalReadyHouseholds:93751},decision:{...pilot.decision,nextCohortMaximum:93751}};
 const {container}=render(<WaterPilotEvidence pilot={protectedPilot}/>);
 expect(container).not.toHaveTextContent('93751'); expect(screen.getByText(/Water pilot evidence is protected/)).toBeInTheDocument(); expect(container.querySelector('table')).toBeNull();
});
test('shared report and print preserve all pilot content and suppress an unavailable outer campaign',()=>{
 const {container,rerender}=render(<SponsorReviewReport report={report(pilot)} syntheticInsurer/>);
 const printed=new DOMParser().parseFromString(printableSponsorReport(report(pilot),null,true),'text/html');
 const normalize=e=>e.textContent.replace(/\s+/g,' ').trim();
 expect(normalize(printed.querySelector('article'))).toBe(normalize(container.querySelector('article')));
 const unavailable=report(pilot);unavailable.partitions[0].state='suppressed';
 rerender(<SponsorReviewReport report={unavailable} syntheticInsurer/>);
 expect(container.querySelector('table')).toBeNull(); expect(container).not.toHaveTextContent('£500');
});
test('unknown versions and non-synthetic pilot payloads are not interpreted',()=>{
 const {container,rerender}=render(<WaterPilotEvidence pilot={{...pilot,version:'unknown'}}/>);expect(container).toBeEmptyDOMElement();
 rerender(<WaterPilotEvidence pilot={{...pilot,synthetic:false}}/>);expect(container).toBeEmptyDOMElement();
});

test('never renders an expansion bound for a nonpositive comparison even if the payload proposes it',()=>{
 const {container}=render(<WaterPilotEvidence pilot={{...pilot,comparison:{...pilot.comparison,additionalReadyHouseholds:0},decision:{...pilot.decision,nextCohortMaximum:93751,reason:'93751 households should expand.'}}}/>);
 expect(screen.getByText('Insufficient evidence for expansion.')).toBeInTheDocument();expect(container).not.toHaveTextContent('93751');
});

test.each(['revise_test','do_not_expand','insufficient_evidence'])('renders the server-governed %s decision without an expansion bound',key=>{
 const {container}=render(<WaterPilotEvidence pilot={{...pilot,decision:{...pilot.decision,key,title:'Governed decision '+key,reason:'Supplied scenario reasoning.',nextCohortMaximum:93751}}}/>);
 expect(screen.getByText('Governed decision '+key)).toBeInTheDocument();expect(screen.getByText('Supplied scenario reasoning.')).toBeInTheDocument();expect(container).not.toHaveTextContent('93751');
});
test('labels a supplied illustrative economics ceiling and keeps detailed limitations expandable',()=>{
 const data={...pilot,readinessDefinition:'Locating a stop tap and choosing a safe next step, not tap operation.',decision:{...pilot.decision,economicsAssumption:{currency:'GBP',maximumCostPerAdditionalReadyHousehold:150,approved:false,label:'Illustrative scenario ceiling'}}};
 render(<WaterPilotEvidence pilot={data}/>);
 expect(screen.getByText(/Illustrative scenario ceiling/)).toHaveTextContent('£150.00');expect(screen.getByText(/Illustrative scenario ceiling/)).toHaveTextContent('not approved');
 expect(screen.getByText(data.readinessDefinition)).toBeInTheDocument();expect(screen.getByText('Method and full limitations').closest('details')).not.toHaveAttribute('open');
});

test('the shared report fails closed for an unsupported pilot without falling through to missing legacy metrics',()=>{
 const {container}=render(<SponsorReviewReport report={report({...pilot,version:'future-version',arms:[{households:93751}]})} syntheticInsurer/>);
 expect(screen.getByText(/water pilot report version is not supported/)).toBeInTheDocument();expect(container).not.toHaveTextContent('93751');expect(container.querySelector('table')).toBeNull();
});

test('a protected arm suppresses the whole block to prevent reconstruction across categories',()=>{
 const {container}=render(<WaterPilotEvidence pilot={{...pilot,arms:[{...pilot.arms[0],state:'suppressed',households:93751},pilot.arms[1]]}}/>);
 expect(container).not.toHaveTextContent('93751');expect(container.querySelector('table')).toBeNull();expect(container).not.toHaveTextContent('£500');
});

test('an incomplete comparison block cannot disclose a proposed expansion or derived values',()=>{
 const {container}=render(<WaterPilotEvidence pilot={{...pilot,arms:[],decision:{...pilot.decision,nextCohortMaximum:93751}}}/>);
 expect(container).not.toHaveTextContent('93751');expect(container.querySelector('table')).toBeNull();expect(container).not.toHaveTextContent('£500');
});

test('a privacy-suppressed comparison also hides its reconstructable source rows and arm costs',()=>{
 const {container}=render(<WaterPilotEvidence pilot={{...pilot,comparison:{...pilot.comparison,state:'suppressed'}}}/>);
 expect(container.querySelector('table')).toBeNull();expect(container).not.toHaveTextContent('15 of 20');expect(container).not.toHaveTextContent('£900');expect(container).not.toHaveTextContent('£400');
 expect(screen.getByText(/Water pilot evidence is protected/)).toBeInTheDocument();
 const printed=new DOMParser().parseFromString(printableSponsorReport(report({...pilot,comparison:{...pilot.comparison,state:'suppressed'}}),null,true),'text/html');
 expect(printed.querySelector('table')).toBeNull();expect(printed.body.textContent).not.toContain('£900');
});
