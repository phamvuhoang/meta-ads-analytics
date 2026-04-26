export interface PromptArgument {
  name: string;
  description: string;
  required: boolean;
}

export interface PromptDefinition {
  name: string;
  description: string;
  arguments: PromptArgument[];
  build(args: Record<string, string | undefined>): string;
}

function accountClause(args: Record<string, string | undefined>): string {
  if (args.account_id) return `Use ad account \`${args.account_id}\`.`;
  return "Use the configured default ad account. If the server asks for account_id, call list_ad_accounts and ask the user to pick.";
}

export const PROMPTS: PromptDefinition[] = [
  {
    name: "weekly-report",
    description: "Báo cáo hiệu suất tuần qua",
    arguments: [
      {
        name: "account_id",
        description: "Optional Meta ad account id, e.g. act_1234567890.",
        required: false
      }
    ],
    build(args) {
      return [
        accountClause(args),
        "Create a weekly Meta Ads performance report.",
        "1. Pull account-level get_insights for last_7d.",
        "2. Pull the comparable previous 7 days using since/until or last_14d minus last_7d if needed.",
        "3. List ACTIVE campaigns and pull campaign-level get_insights for the same ranges.",
        "4. Rank top 3 winners and top 3 losers by spend efficiency: prefer ROAS, else cost per purchase/lead/result.",
        "5. Surface account ROAS, CPM, CTR, spend, purchases/leads, and WoW direction.",
        "6. End with 2-3 concrete recommendations in the user's language.",
        "Output: headline insight, compact metric table, recommendations."
      ].join("\n");
    }
  },
  {
    name: "daily-summary",
    description: "Tóm tắt hiệu suất hôm qua",
    arguments: [
      {
        name: "account_id",
        description: "Optional Meta ad account id.",
        required: false
      }
    ],
    build(args) {
      return [
        accountClause(args),
        "Create a daily Meta Ads summary for yesterday.",
        "1. Pull get_insights at account level for date_preset=yesterday and date_preset=last_7d.",
        "2. Treat last_7d / 7 as the trailing daily baseline.",
        "3. List ACTIVE campaigns and flag any campaign whose yesterday spend is >20% above its trailing-7-day daily average.",
        "4. Flag account-level CTR, CPM, or ROAS deviations >30% from the 7-day baseline.",
        "Keep the answer concise and operational."
      ].join("\n");
    }
  },
  {
    name: "campaign-autopsy",
    description: "Phân tích chi tiết campaign",
    arguments: [
      {
        name: "campaign_id_or_name",
        description: "Campaign id or partial campaign name.",
        required: true
      },
      {
        name: "date_range",
        description: "Optional preset such as last_7d/last_28d or a since..until range.",
        required: false
      }
    ],
    build(args) {
      return [
        `Campaign target: ${args.campaign_id_or_name ?? "(ask the user for the campaign)"}.`,
        `Date range: ${args.date_range ?? "last_7d"}.`,
        "1. Resolve campaign id with search if a name was supplied.",
        "2. Pull get_insights at campaign level.",
        "3. Call list_adsets, then get_insights for each ad set.",
        "4. Call list_ads for the campaign and get_insights for enough ads to identify top 5 and bottom 5 by efficiency.",
        "5. Call get_ad_creative for the top ad and bottom ad and compare hook, copy, CTA, visual, and destination.",
        "6. Use get_insights_breakdown for placement or age/gender when it can explain the result.",
        "End with prioritized recommendations."
      ].join("\n");
    }
  },
  {
    name: "ab-comparison",
    description: "So sánh hai đối tượng quảng cáo",
    arguments: [
      { name: "entity_a", description: "First campaign/adset/ad id or name.", required: true },
      { name: "entity_b", description: "Second campaign/adset/ad id or name.", required: true },
      {
        name: "date_range",
        description: "Optional preset such as last_7d/last_28d or a since..until range.",
        required: false
      }
    ],
    build(args) {
      return [
        `Compare entity A: ${args.entity_a ?? "(missing)"} with entity B: ${args.entity_b ?? "(missing)"}.`,
        `Date range: ${args.date_range ?? "last_7d"}.`,
        "1. Resolve ids with search if names were supplied.",
        "2. Ensure both entities are the same level: campaign vs campaign, adset vs adset, or ad vs ad.",
        "3. Pull get_insights for both with the same date range.",
        "4. Produce a side-by-side table: spend, impressions, reach, CTR, CPM, CPC, link_clicks, purchases/leads, purchase_value, ROAS.",
        "5. If combined impressions < 1000 OR combined link_clicks < 50, add a clear low-sample caveat.",
        "Only declare a winner if the evidence is strong."
      ].join("\n");
    }
  },
  {
    name: "budget-pacing",
    description: "Theo dõi ngân sách tháng này",
    arguments: [
      { name: "account_id", description: "Optional Meta ad account id.", required: false },
      {
        name: "target_budget",
        description: "Optional monthly target in the account's native currency.",
        required: false
      }
    ],
    build(args) {
      return [
        accountClause(args),
        args.target_budget
          ? `Monthly target budget: ${args.target_budget}.`
          : "No explicit target_budget was supplied; compute a reference target when possible.",
        "1. Pull account get_insights with date_preset=this_month for MTD spend.",
        "2. Compute linear pace: day_of_month / days_in_month, and projected EOM spend.",
        "3. If target_budget is supplied, flag over pace when >120% and under pace when <80%.",
        "4. If no target is supplied, list ACTIVE campaigns and choose one mode:",
        "   - all daily-budget, non-CBO: reference target = sum daily budgets * days_in_month.",
        "   - any CBO: include campaign-level daily_budget for CBO campaigns and skip their ad sets to avoid double-count.",
        "   - any lifetime-budget campaign: omit reference target and explain that lifetime budgets do not map cleanly to monthly pacing.",
        "5. Always state which pacing mode was used."
      ].join("\n");
    }
  }
];

export function findPrompt(name: string): PromptDefinition | undefined {
  return PROMPTS.find((prompt) => prompt.name === name);
}

