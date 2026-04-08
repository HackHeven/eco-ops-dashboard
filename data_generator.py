import json
import random
from datetime import datetime, timedelta

def generate_data():
    costs = []
    emissions = []
    labels = []
    
    base_cost = 15000
    base_emission = 5.5
    
    for i in range(30):
        # random walks
        cost_diff = random.uniform(-500, 500)
        emission_diff = cost_diff * 0.0003 + random.uniform(-0.1, 0.1)
        
        base_cost += cost_diff
        base_emission += emission_diff
        
        costs.append(round(base_cost, 2))
        emissions.append(round(max(2.0, base_emission), 2))
        labels.append((datetime.now() - timedelta(days=29-i)).strftime('%b %d'))

    data = {
        "monthlyOverview": {
            "labels": labels,
            "costs": costs,
            "emissions": emissions,
        },
        "services": {
            "labels": ['Compute (EC2)', 'Database (RDS)', 'Storage (S3)', 'Networking'],
            "values": [45, 25, 20, 10]
        },
        "kpis": {
            "totalCost": round(costs[-1], 2),
            "totalCostTrend": round((costs[-1] - costs[0]) / costs[0] * 100, 1),
            "totalCarbon": round(emissions[-1], 2),
            "totalCarbonTrend": round((emissions[-1] - emissions[0]) / emissions[0] * 100, 1)
        },
        "resources": [
            {"name": "prod-db-cluster", "type": "RDS - db.r6g.xlarge", "region": "us-east-1", "cost": 420.00, "status": "Running"},
            {"name": "web-server-01", "type": "EC2 - t3.medium", "region": "us-east-1", "cost": 41.76, "status": "Running"},
            {"name": "web-server-02", "type": "EC2 - t3.medium", "region": "eu-west-1", "cost": 45.10, "status": "Running"},
            {"name": "batch-worker-spot", "type": "EC2 - c5.large", "region": "eu-north-1", "cost": 18.50, "status": "Stopped"},
            {"name": "data-lake-bucket", "type": "S3 Standard", "region": "Global", "cost": 850.00, "status": "Active"}
        ]
    }
    
    with open('data.json', 'w') as f:
        json.dump(data, f, indent=4)
        print("Successfully generated data.json")

if __name__ == '__main__':
    generate_data()
